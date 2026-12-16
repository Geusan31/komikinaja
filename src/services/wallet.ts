import { supabase } from './supabase';
import type {
  CoinPackage,
  Transaction,
  TransactionType,
  TransactionStatus,
  SupportMessage,
  SupporterLeaderboardItem,
  CreatorEarningsSummary,
} from '../types/monetization';

// Paket Koin Demo sesuai PRD v2.2 (dengan label jelas dan harga simulasi)
export const COIN_PACKAGES: CoinPackage[] = [
  {
    id: 'demo-pack-starter',
    name: 'Paket Pemula',
    coinAmount: 100,
    priceIdr: 10000,
    popular: false,
  },
  {
    id: 'demo-pack-popular',
    name: 'Paket Populer',
    coinAmount: 300,
    priceIdr: 28000,
    bonusCoins: 20,
    popular: true,
  },
  {
    id: 'demo-pack-fan',
    name: 'Paket Antusias',
    coinAmount: 650,
    priceIdr: 55000,
    bonusCoins: 50,
    popular: false,
  },
  {
    id: 'demo-pack-sultan',
    name: 'Paket Sultan',
    coinAmount: 1400,
    priceIdr: 110000,
    bonusCoins: 150,
    popular: false,
  },
];

/** Baris mentah dari tabel support_messages di Supabase. */
interface SupportMessageRow {
  id: string;
  donor_user_id: string;
  creator_id: string;
  comic_id: string | null;
  coin_amount: number;
  message: string | null;
  is_anonymous: boolean;
  created_at: string;
}

/** Baris profil donor (nama & avatar), diambil terpisah dari tabel profiles. */
interface ProfileRow {
  id: string;
  username: string | null;
  avatar_url: string | null;
}

/** Baris mentah dari tabel transactions di Supabase. */
interface TransactionRow {
  id: string;
  transaction_type: TransactionType;
  status: TransactionStatus;
  actor_user_id: string;
  recipient_user_id: string | null;
  comic_id: string | null;
  chapter_id: string | null;
  coin_amount: number;
  gross_amount_idr: number | null;
  is_demo: boolean;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

const LOCAL_WALLET_PREFIX = 'komikinaja_demo_wallet_';
const LOCAL_TX_KEY = 'komikinaja_demo_tx_';
const LOCAL_UNLOCK_KEY = 'komikinaja_demo_unlocks_';
const LOCAL_TIPS_KEY = 'komikinaja_demo_tips';

const getLocalCoins = (userId: string): number => {
  if (typeof window === 'undefined') return 200;
  const val = window.localStorage.getItem(LOCAL_WALLET_PREFIX + userId);
  if (val === null) {
    // Berikan modal awal 200 koin demo untuk pengujian UX yang mulus
    window.localStorage.setItem(LOCAL_WALLET_PREFIX + userId, '200');
    return 200;
  }
  return Number(val) || 0;
};

/**
 * Kabari seluruh UI (Navbar, dompet, profil) bahwa saldo koin berubah.
 * Event `storage` tidak terpicu di tab yang sama, jadi kita pakai event
 * kustom agar saldo langsung ter-update tanpa reload.
 */
export const notifyWalletChanged = (): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('komikinaja:wallet-changed'));
};

const setLocalCoins = (userId: string, coins: number): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_WALLET_PREFIX + userId, String(Math.max(0, coins)));
  notifyWalletChanged();
};

const getLocalTransactions = (userId: string): Transaction[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TX_KEY + userId);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const addLocalTransaction = (userId: string, tx: Transaction): void => {
  if (typeof window === 'undefined') return;
  const list = getLocalTransactions(userId);
  list.unshift(tx);
  window.localStorage.setItem(LOCAL_TX_KEY + userId, JSON.stringify(list));
};

const getLocalUnlocks = (userId: string): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_UNLOCK_KEY + userId);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const addLocalUnlock = (userId: string, chapterId: string): void => {
  if (typeof window === 'undefined') return;
  const list = getLocalUnlocks(userId);
  if (!list.includes(chapterId)) {
    list.push(chapterId);
    window.localStorage.setItem(LOCAL_UNLOCK_KEY + userId, JSON.stringify(list));
  }
};

const getAllLocalSupportMessages = (): SupportMessage[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TIPS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const addLocalSupportMessage = (msg: SupportMessage): void => {
  if (typeof window === 'undefined') return;
  const list = getAllLocalSupportMessages();
  list.unshift(msg);
  window.localStorage.setItem(LOCAL_TIPS_KEY, JSON.stringify(list));
};

// ----------------------------------------------------------------------
// API Wallet
// ----------------------------------------------------------------------

/** Mengambil saldo koin pembaca (dengan sync lokal demo) */
export const getCoinBalance = async (userId: string): Promise<number> => {
  if (!userId) return 0;
  if (!supabase) return getLocalCoins(userId);

  try {
    const { data, error } = await supabase
      .from('wallets')
      .select('balance_coins')
      .eq('user_id', userId)
      .eq('wallet_type', 'reader')
      .maybeSingle();

    if (error || !data) {
      return getLocalCoins(userId);
    }
    return Number(data.balance_coins);
  } catch {
    return getLocalCoins(userId);
  }
};

/** Top-up Koin Demo (Simulasi) */
export const topUpCoinsDemo = async (
  userId: string,
  pkg: CoinPackage,
): Promise<{ success: boolean; newBalance: number; error: string | null }> => {
  if (!userId) return { success: false, newBalance: 0, error: 'User tidak ditemukan' };

  const totalAdded = pkg.coinAmount + (pkg.bonusCoins || 0);

  const tx: Transaction = {
    id: 'demo-tx-' + crypto.randomUUID(),
    type: 'top_up',
    status: 'succeeded',
    actorUserId: userId,
    coinAmount: totalAdded,
    grossAmountIdr: pkg.priceIdr,
    isDemo: true,
    metadata: { packageName: pkg.name, bonusCoins: pkg.bonusCoins || 0 },
    createdAt: new Date().toISOString(),
  };

  // Jalur utama: RPC atomik di Supabase.
  if (supabase) {
    const { data, error } = await supabase.rpc('top_up_demo', { p_package_id: pkg.id });
    if (!error && data) {
      const res = data as { success?: boolean; newBalance?: number; error?: string | null };
      if (res.success) {
        const newBal = Number(res.newBalance ?? 0);
        setLocalCoins(userId, newBal);
        addLocalTransaction(userId, tx);
        return { success: true, newBalance: newBal, error: null };
      }
      return {
        success: false,
        newBalance: Number(res.newBalance ?? 0),
        error: res.error ?? 'Gagal melakukan top-up.',
      };
    }
  }

  // Fallback lokal (offline / migrasi 0009 belum dijalankan).
  const current = getLocalCoins(userId);
  const newBal = current + totalAdded;
  setLocalCoins(userId, newBal);
  addLocalTransaction(userId, tx);
  return { success: true, newBalance: newBal, error: null };
};

/** Cek apakah chapter sudah di-unlock oleh user */
export const isChapterUnlocked = async (userId: string, chapterId: string): Promise<boolean> => {
  if (!userId || !chapterId) return false;

  // Sumber kebenaran adalah database. Cache lokal hanya dipakai saat offline.
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('chapter_unlocks')
        .select('id')
        .eq('user_id', userId)
        .eq('chapter_id', chapterId)
        .maybeSingle();
      if (error) return getLocalUnlocks(userId).includes(chapterId);
      if (data) {
        addLocalUnlock(userId, chapterId);
        return true;
      }
      return false;
    } catch {
      return getLocalUnlocks(userId).includes(chapterId);
    }
  }

  return getLocalUnlocks(userId).includes(chapterId);
};

/** Membuka Chapter Premium dengan Koin */
export const unlockChapter = async (
  userId: string,
  comicId: string,
  comicTitle: string,
  chapterId: string,
  chapterNumber: number,
  priceCoins: number,
  creatorId?: string | null,
): Promise<{ success: boolean; newBalance: number; error: string | null }> => {
  if (!userId) return { success: false, newBalance: 0, error: 'Silakan masuk terlebih dahulu' };

  const tx: Transaction = {
    id: 'demo-tx-' + crypto.randomUUID(),
    type: 'chapter_purchase',
    status: 'succeeded',
    actorUserId: userId,
    recipientUserId: creatorId,
    comicId,
    comicTitle,
    chapterId,
    chapterNumber,
    coinAmount: priceCoins,
    isDemo: true,
    createdAt: new Date().toISOString(),
  };

  // Jalur utama: RPC atomik (potong saldo + catat transaksi + earning kreator).
  if (supabase) {
    const { data, error } = await supabase.rpc('unlock_chapter', { p_chapter_id: chapterId });
    if (!error && data) {
      const res = data as { success?: boolean; newBalance?: number; error?: string | null };
      if (res.success) {
        const newBal = Number(res.newBalance ?? 0);
        setLocalCoins(userId, newBal);
        addLocalUnlock(userId, chapterId);
        addLocalTransaction(userId, tx);
        return { success: true, newBalance: newBal, error: null };
      }
      return {
        success: false,
        newBalance: Number(res.newBalance ?? 0),
        error: res.error ?? 'Gagal membuka chapter.',
      };
    }
  }

  // Fallback lokal: offline atau migrasi 0009 belum dijalankan.
  const already = await isChapterUnlocked(userId, chapterId);
  if (already) {
    const cur = await getCoinBalance(userId);
    return { success: true, newBalance: cur, error: null };
  }

  const currentCoins = await getCoinBalance(userId);
  if (currentCoins < priceCoins) {
    return {
      success: false,
      newBalance: currentCoins,
      error: `Saldo koin tidak mencukupi (Butuh ${priceCoins} koin, saldo kamu ${currentCoins} koin).`,
    };
  }

  const newBal = currentCoins - priceCoins;
  setLocalCoins(userId, newBal);
  addLocalUnlock(userId, chapterId);
  addLocalTransaction(userId, tx);
  return { success: true, newBalance: newBal, error: null };
};

/** Mengirim Tip / Dukungan kepada Kreator */
export const sendAuthorTip = async (input: {
  donorUserId: string;
  donorName: string;
  donorAvatar: string | null;
  creatorId: string;
  comicId?: string | null;
  comicTitle?: string | null;
  coinAmount: number;
  message?: string;
  isAnonymous?: boolean;
}): Promise<{ success: boolean; newBalance: number; error: string | null }> => {
  const { donorUserId, donorName, donorAvatar, creatorId, comicId, comicTitle, coinAmount, message, isAnonymous } =
    input;

  if (!donorUserId) return { success: false, newBalance: 0, error: 'Silakan masuk terlebih dahulu' };
  if (donorUserId === creatorId) {
    return { success: false, newBalance: 0, error: 'Kreator tidak dapat memberi tip pada diri sendiri.' };
  }
  if (coinAmount <= 0) {
    return { success: false, newBalance: 0, error: 'Jumlah koin harus lebih dari nol.' };
  }

  const txId = 'demo-tx-' + crypto.randomUUID();
  const tx: Transaction = {
    id: txId,
    type: 'author_tip',
    status: 'succeeded',
    actorUserId: donorUserId,
    recipientUserId: creatorId,
    comicId,
    comicTitle,
    coinAmount,
    isDemo: true,
    metadata: { message, isAnonymous: Boolean(isAnonymous) },
    createdAt: new Date().toISOString(),
  };

  const supportMsg: SupportMessage = {
    id: 'demo-msg-' + crypto.randomUUID(),
    donorUserId,
    donorName: isAnonymous ? 'Supporter Baik Hati' : donorName,
    donorAvatar: isAnonymous ? null : donorAvatar,
    creatorId,
    comicId,
    comicTitle,
    coinAmount,
    message: message?.trim() || null,
    isAnonymous: Boolean(isAnonymous),
    createdAt: new Date().toISOString(),
  };

  // Jalur utama: RPC atomik (potong saldo + tip + earning kreator).
  if (supabase) {
    const { data, error } = await supabase.rpc('send_tip', {
      p_creator_id: creatorId,
      p_comic_id: comicId ?? null,
      p_comic_title: comicTitle ?? null,
      p_coin_amount: coinAmount,
      p_message: message ?? null,
      p_is_anonymous: Boolean(isAnonymous),
    });
    if (!error && data) {
      const res = data as { success?: boolean; newBalance?: number; error?: string | null };
      if (res.success) {
        const newBal = Number(res.newBalance ?? 0);
        setLocalCoins(donorUserId, newBal);
        addLocalTransaction(donorUserId, tx);
        addLocalSupportMessage(supportMsg);
        return { success: true, newBalance: newBal, error: null };
      }
      return {
        success: false,
        newBalance: Number(res.newBalance ?? 0),
        error: res.error ?? 'Gagal mengirim dukungan.',
      };
    }
  }

  // Fallback lokal (offline / migrasi 0009 belum dijalankan).
  const current = await getCoinBalance(donorUserId);
  if (current < coinAmount) {
    return {
      success: false,
      newBalance: current,
      error: `Saldo koin tidak mencukupi (Butuh ${coinAmount} koin, saldo kamu ${current} koin).`,
    };
  }

  const newBal = current - coinAmount;
  setLocalCoins(donorUserId, newBal);
  addLocalTransaction(donorUserId, tx);
  addLocalSupportMessage(supportMsg);
  return { success: true, newBalance: newBal, error: null };
};

/** Hitung leaderboard 5 supporter teratas dari daftar pesan dukungan. */
const buildLeaderboard = (messages: SupportMessage[]): SupporterLeaderboardItem[] => {
  const totals: Record<string, { name: string; avatar: string | null; coins: number; lastMsg?: string | null }> = {};
  messages.forEach((m) => {
    const key = m.isAnonymous ? 'anon' : m.donorUserId;
    const entry = totals[key] ?? {
      name: m.isAnonymous ? 'Supporter Baik Hati' : m.donorName,
      avatar: m.isAnonymous ? null : m.donorAvatar,
      coins: 0,
      lastMsg: m.message,
    };
    entry.coins += m.coinAmount;
    if (m.message) entry.lastMsg = m.message;
    totals[key] = entry;
  });

  return Object.entries(totals)
    .map(([userId, data]): SupporterLeaderboardItem => ({
      userId,
      userName: data.name,
      userAvatar: data.avatar,
      totalCoins: data.coins,
      rank: 0,
      recentMessage: data.lastMsg,
    }))
    .sort((a, b) => b.totalCoins - a.totalCoins)
    .slice(0, 5)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
};

/** Filter pesan dukungan berdasarkan target komik/kreator. */
const filterSupportMessages = (
  messages: SupportMessage[],
  target: { creatorId?: string; comicId?: string },
): SupportMessage[] => {
  if (target.comicId) return messages.filter((m) => m.comicId === target.comicId);
  if (target.creatorId) return messages.filter((m) => m.creatorId === target.creatorId);
  return messages;
};

/** Ambil Support Wall & Leaderboard Supporter */
export const getSupportWall = async (
  target: { creatorId?: string; comicId?: string },
): Promise<{ leaderboard: SupporterLeaderboardItem[]; recentMessages: SupportMessage[] }> => {
  // Sumber utama: tabel support_messages (shared antar semua pengguna/perangkat).
  if (supabase) {
    try {
      let query = supabase
        .from('support_messages')
        .select('id, donor_user_id, creator_id, comic_id, coin_amount, message, is_anonymous, created_at')
        .order('created_at', { ascending: false });

      if (target.comicId) {
        query = query.eq('comic_id', target.comicId);
      } else if (target.creatorId) {
        query = query.eq('creator_id', target.creatorId);
      }

      const { data, error } = await query;
      if (!error && data) {
        const rows = data as SupportMessageRow[];
        // Nama & avatar donor tidak disimpan di support_messages; ambil dari profiles.
        const donorIds = Array.from(new Set(rows.filter((r) => !r.is_anonymous).map((r) => r.donor_user_id)));
        const donors = new Map<string, ProfileRow>();
        if (donorIds.length > 0) {
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, username, avatar_url')
            .in('id', donorIds);
          (profiles as ProfileRow[] | null)?.forEach((p) => donors.set(p.id, p));
        }

        const messages: SupportMessage[] = rows.map((row) => {
          const profile = donors.get(row.donor_user_id);
          return {
            id: row.id,
            donorUserId: row.donor_user_id,
            donorName: row.is_anonymous ? 'Supporter Baik Hati' : (profile?.username ?? 'Supporter'),
            donorAvatar: row.is_anonymous ? null : (profile?.avatar_url ?? null),
            creatorId: row.creator_id,
            comicId: row.comic_id ?? null,
            comicTitle: null,
            coinAmount: row.coin_amount,
            message: row.message ?? null,
            isAnonymous: Boolean(row.is_anonymous),
            createdAt: row.created_at,
          };
        });
        const filtered = filterSupportMessages(messages, target);
        return {
          leaderboard: buildLeaderboard(filtered),
          recentMessages: filtered.slice(0, 10),
        };
      }
    } catch {
      // Jatuh ke perhitungan lokal di bawah.
    }
  }

  // Fallback lokal: hanya pesan dukungan yang tercatat di browser ini.
  const messages = filterSupportMessages(getAllLocalSupportMessages(), target);
  return {
    leaderboard: buildLeaderboard(messages),
    recentMessages: messages.slice(0, 10),
  };
};

/** Ambil Ringkasan Pendapatan Kreator (Creator Wallet) */
export const getCreatorEarningsSummary = async (creatorId: string): Promise<CreatorEarningsSummary> => {
  // Sumber utama: tabel creator_earnings (mencakup pembelian chapter & tip).
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('creator_earnings')
        .select('gross_coins, platform_fee_coins, creator_net_coins, status')
        .eq('creator_id', creatorId);

      if (!error && data) {
        let grossCoins = 0;
        let platformFeeCoins = 0;
        let netCoins = 0;
        let availablePayoutCoins = 0;

        for (const row of data as Array<{
          gross_coins: number;
          platform_fee_coins: number;
          creator_net_coins: number;
          status: string;
        }>) {
          const gross = Number(row.gross_coins) || 0;
          const platform = Number(row.platform_fee_coins) || 0;
          const net = Number(row.creator_net_coins) || 0;
          grossCoins += gross;
          platformFeeCoins += platform;
          netCoins += net;
          if (row.status === 'available') availablePayoutCoins += net;
        }

        return {
          grossCoins,
          platformFeeCoins,
          netCoins,
          availablePayoutCoins,
          estimatedNetIdr: netCoins * 100,
        };
      }
    } catch {
      // Jatuh ke perhitungan lokal di bawah.
    }
  }

  // Fallback lokal: hanya tip yang tercatat di browser ini.
  const allTips = getAllLocalSupportMessages().filter((m) => m.creatorId === creatorId);
  const grossCoins = allTips.reduce((acc, m) => acc + m.coinAmount, 0);
  const platformFeeCoins = Math.round(grossCoins * 0.3); // 30% platform
  const netCoins = grossCoins - platformFeeCoins; // 70% net
  const estimatedNetIdr = netCoins * 100; // Simulasi 1 Koin = ~Rp 100

  return {
    grossCoins,
    platformFeeCoins,
    netCoins,
    availablePayoutCoins: netCoins,
    estimatedNetIdr,
  };
};

/** Ambil Riwayat Transaksi Pengguna */
export const getUserTransactions = async (userId: string): Promise<Transaction[]> => {
  if (!userId) return [];

  // Sumber utama: tabel transactions di Supabase (shared antar semua perangkat).
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('id, transaction_type, status, actor_user_id, recipient_user_id, comic_id, chapter_id, coin_amount, gross_amount_idr, is_demo, metadata, created_at')
        .or(`actor_user_id.eq.${userId},recipient_user_id.eq.${userId}`)
        .order('created_at', { ascending: false });

      if (!error && data) {
        return (data as TransactionRow[]).map((row): Transaction => ({
          id: row.id,
          type: row.transaction_type,
          status: row.status,
          actorUserId: row.actor_user_id,
          recipientUserId: row.recipient_user_id ?? null,
          comicId: row.comic_id ?? null,
          comicTitle: typeof row.metadata?.comicTitle === 'string' ? row.metadata.comicTitle : null,
          chapterId: row.chapter_id ?? null,
          chapterNumber: typeof row.metadata?.chapterNumber === 'number' ? row.metadata.chapterNumber : null,
          coinAmount: row.coin_amount,
          grossAmountIdr: row.gross_amount_idr ?? undefined,
          isDemo: row.is_demo ?? true,
          metadata: row.metadata ?? {},
          createdAt: row.created_at,
        }));
      }
    } catch {
      // Jatuh ke perhitungan lokal di bawah.
    }
  }

  return getLocalTransactions(userId);
};
