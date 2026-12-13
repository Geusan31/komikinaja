import { supabase } from './supabase';
import type {
  Community,
  CommunityPost,
  CommunityComment,
  CommunityType,
} from '../types/community';

const isUuid = (v: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

interface CommunityRow {
  id: string;
  type: string;
  target_id: string;
  name: string;
  description: string | null;
  rules: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  creator_id: string | null;
  created_at: string;
}

const mapCommunity = (
  row: CommunityRow,
  memberCount: number,
  postCount: number,
  isMember: boolean,
): Community => ({
  id: row.id,
  type: row.type as CommunityType,
  targetId: row.target_id,
  name: row.name,
  description: row.description,
  rules: row.rules,
  avatarUrl: row.avatar_url,
  coverUrl: row.cover_url,
  creatorId: row.creator_id,
  memberCount,
  postCount,
  isMember,
  createdAt: row.created_at,
});

const countMembers = async (communityId: string): Promise<number> => {
  if (!supabase) return 0;
  const { count } = await supabase
    .from('community_members')
    .select('id', { count: 'exact', head: true })
    .eq('community_id', communityId);
  return count ?? 0;
};

const countPosts = async (communityId: string): Promise<number> => {
  if (!supabase) return 0;
  const { count } = await supabase
    .from('community_posts')
    .select('id', { count: 'exact', head: true })
    .eq('community_id', communityId);
  return count ?? 0;
};

const getJoinedIds = async (userId: string): Promise<string[]> => {
  if (!supabase) return [];
  const { data } = await supabase
    .from('community_members')
    .select('community_id')
    .eq('user_id', userId);
  return (data ?? []).map((r) => r.community_id as string);
};

const isMemberOf = async (communityId: string, userId?: string): Promise<boolean> => {
  if (!supabase || !userId) return false;
  const { data } = await supabase
    .from('community_members')
    .select('id')
    .eq('community_id', communityId)
    .eq('user_id', userId)
    .maybeSingle();
  return data !== null;
};

/** Daftar semua komunitas dengan opsi filter */
export const listCommunities = async (
  type?: 'all' | 'creator' | 'comic',
  userId?: string,
): Promise<Community[]> => {
  if (!supabase) return [];
  let q = supabase.from('communities').select('*').order('created_at', { ascending: false });
  if (type && type !== 'all') q = q.eq('type', type);
  const { data, error } = await q;
  if (error || !data) return [];
  const joinedIds = userId ? await getJoinedIds(userId) : [];
  const result = await Promise.all(
    (data as CommunityRow[]).map(async (c) => {
      const [mc, pc] = await Promise.all([countMembers(c.id), countPosts(c.id)]);
      return mapCommunity(c, mc, pc, joinedIds.includes(c.id));
    }),
  );
  return result;
};

/** Ambil komunitas yang diikuti pengguna */
export const getMyCommunities = async (userId: string): Promise<Community[]> => {
  if (!supabase || !userId) return [];
  const joinedIds = await getJoinedIds(userId);
  if (joinedIds.length === 0) return [];
  const { data, error } = await supabase
    .from('communities')
    .select('*')
    .in('id', joinedIds);
  if (error || !data) return [];
  const result = await Promise.all(
    (data as CommunityRow[]).map(async (c) => {
      const [mc, pc] = await Promise.all([countMembers(c.id), countPosts(c.id)]);
      return mapCommunity(c, mc, pc, true);
    }),
  );
  return result;
};

/** Ambil detail satu komunitas */
export const getCommunityDetail = async (
  communityId: string,
  userId?: string,
): Promise<Community | null> => {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('communities')
    .select('*')
    .eq('id', communityId)
    .maybeSingle();
  if (error || !data) return null;
  const [mc, pc, member] = await Promise.all([
    countMembers(communityId),
    countPosts(communityId),
    isMemberOf(communityId, userId),
  ]);
  return mapCommunity(data as CommunityRow, mc, pc, member);
};

/** Gabung atau keluar dari komunitas */
export const toggleJoinCommunity = async (
  communityId: string,
  userId: string,
): Promise<{ isMember: boolean; memberCount: number }> => {
  if (!supabase) return { isMember: false, memberCount: 0 };
  const currently = await isMemberOf(communityId, userId);
  if (currently) {
    await supabase
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', userId);
  } else {
    await supabase
      .from('community_members')
      .insert({ community_id: communityId, user_id: userId });
  }
  const mc = await countMembers(communityId);
  return { isMember: !currently, memberCount: mc };
};

/** Ambil daftar postingan dalam komunitas */
export const listCommunityPosts = async (communityId: string): Promise<CommunityPost[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('community_posts')
    .select('id, community_id, author_id, title, content, is_author_badge, is_spoiler, likes_count, created_at, profiles(username, avatar_url)')
    .eq('community_id', communityId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];

  const rows = (data ?? []) as unknown as Array<Record<string, unknown>>;
  const postIds = rows.map((p) => String(p.id));
  // Hitung komentar per post
  const commentCounts = new Map<string, number>();
  if (postIds.length > 0) {
    const { data: comments } = await supabase
      .from('community_comments')
      .select('post_id')
      .in('post_id', postIds);
    for (const c of (comments ?? []) as Array<Record<string, unknown>>) {
      const pid = String(c.post_id);
      commentCounts.set(pid, (commentCounts.get(pid) ?? 0) + 1);
    }
  }

  return rows.map((p) => ({
    id: String(p.id),
    communityId: String(p.community_id),
    authorId: String(p.author_id),
    authorName: String((p.profiles as { username?: string } | null)?.username ?? 'Anggota'),
    authorAvatar: ((p.profiles as { avatar_url?: string } | null)?.avatar_url ?? null) as string | null,
    title: String(p.title),
    content: String(p.content),
    isAuthorBadge: Boolean(p.is_author_badge),
    isSpoiler: Boolean(p.is_spoiler),
    likesCount: Number(p.likes_count ?? 0),
    commentsCount: commentCounts.get(String(p.id)) ?? 0,
    createdAt: String(p.created_at),
  }));
};

/** Buat postingan baru di komunitas */
export const createCommunityPost = async (input: {
  communityId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string | null;
  title: string;
  content: string;
  isAuthorBadge?: boolean;
  isSpoiler?: boolean;
}): Promise<CommunityPost> => {
  if (!supabase) {
    throw new Error('Supabase belum dikonfigurasi.');
  }
  const { data, error } = await supabase
    .from('community_posts')
    .insert({
      community_id: input.communityId,
      author_id: input.authorId,
      title: input.title.trim(),
      content: input.content.trim(),
      is_author_badge: Boolean(input.isAuthorBadge),
      is_spoiler: Boolean(input.isSpoiler),
    })
    .select('id, community_id, author_id, title, content, is_author_badge, is_spoiler, likes_count, created_at')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Gagal membuat postingan.');

  return {
    id: data.id as string,
    communityId: data.community_id as string,
    authorId: data.author_id as string,
    authorName: input.authorName,
    authorAvatar: input.authorAvatar,
    title: data.title as string,
    content: data.content as string,
    isAuthorBadge: Boolean(data.is_author_badge),
    isSpoiler: Boolean(data.is_spoiler),
    likesCount: Number(data.likes_count ?? 0),
    commentsCount: 0,
    createdAt: data.created_at as string,
  };
};

/** Suka postingan (Like) */
export const likePost = async (postId: string): Promise<number> => {
  if (!supabase) return 0;
  const { data: row } = await supabase
    .from('community_posts')
    .select('likes_count')
    .eq('id', postId)
    .maybeSingle();
  const next = Number(row?.likes_count ?? 0) + 1;
  const { error } = await supabase
    .from('community_posts')
    .update({ likes_count: next })
    .eq('id', postId);
  if (error) return Number(row?.likes_count ?? 0);
  return next;
};

/** Ambil komentar untuk postingan */
export const listPostComments = async (postId: string): Promise<CommunityComment[]> => {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('community_comments')
    .select('id, post_id, user_id, content, is_spoiler, created_at, profiles(username, avatar_url)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((c) => ({
    id: String(c.id),
    postId: String(c.post_id),
    userId: String(c.user_id),
    userName: String((c.profiles as { username?: string } | null)?.username ?? 'Anggota'),
    userAvatar: ((c.profiles as { avatar_url?: string } | null)?.avatar_url ?? null) as string | null,
    content: String(c.content),
    isSpoiler: Boolean(c.is_spoiler),
    createdAt: String(c.created_at),
  }));
};

/** Tambah komentar pada postingan */
export const addPostComment = async (input: {
  postId: string;
  userId: string;
  userName: string;
  userAvatar: string | null;
  content: string;
  isSpoiler?: boolean;
}): Promise<CommunityComment> => {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  const { data, error } = await supabase
    .from('community_comments')
    .insert({
      post_id: input.postId,
      user_id: input.userId,
      content: input.content.trim(),
      is_spoiler: Boolean(input.isSpoiler),
    })
    .select('id, post_id, user_id, content, is_spoiler, created_at')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Gagal menambah komentar.');
  return {
    id: data.id as string,
    postId: data.post_id as string,
    userId: data.user_id as string,
    userName: input.userName,
    userAvatar: input.userAvatar,
    content: data.content as string,
    isSpoiler: Boolean(data.is_spoiler),
    createdAt: data.created_at as string,
  };
};

/** Cari atau buat komunitas untuk suatu komik atau author */
export const getOrCreateCommunity = async (
  type: CommunityType,
  targetId: string,
  name: string,
  avatarUrl?: string,
  coverUrl?: string,
  creatorId?: string,
): Promise<Community> => {
  if (!supabase) {
    // Fallback minimal tanpa DB: buat objek in-memory (tidak persisten).
    return {
      id: `comm-${type}-${targetId}`,
      type,
      targetId,
      name,
      description: `Selamat datang di komunitas ${name}!`,
      rules: '1. Saling menghormati. 2. Gunakan tag spoiler. 3. SFW only.',
      avatarUrl: avatarUrl || null,
      coverUrl: coverUrl || null,
      creatorId: creatorId && isUuid(creatorId) ? creatorId : null,
      memberCount: 1,
      postCount: 0,
      isMember: true,
      createdAt: new Date().toISOString(),
    };
  }

  // Cari yang sudah ada
  const { data: existing } = await supabase
    .from('communities')
    .select('*')
    .eq('type', type)
    .eq('target_id', targetId)
    .maybeSingle();
  if (existing) {
    const [mc, pc, member] = await Promise.all([
      countMembers(existing.id as string),
      countPosts(existing.id as string),
      isMemberOf(existing.id as string, creatorId),
    ]);
    return mapCommunity(existing as CommunityRow, mc, pc, member);
  }

  // Buat baru
  const { data: created, error } = await supabase
    .from('communities')
    .insert({
      type,
      target_id: targetId,
      name,
      description: `Selamat datang di komunitas ${name}! Ruang diskusi ramah dan seru untuk para pembaca setia.`,
      rules: '1. Saling menghormati. 2. Gunakan tag spoiler untuk bocoran cerita. 3. SFW only.',
      avatar_url: avatarUrl || null,
      cover_url: coverUrl || null,
      creator_id: creatorId && isUuid(creatorId) ? creatorId : null,
    })
    .select('*')
    .single();
  if (error || !created) {
    throw new Error(error?.message ?? 'Gagal membuat komunitas.');
  }
  // Pencipta komunitas (jika ada) otomatis menjadi anggota
  if (creatorId && isUuid(creatorId)) {
    try {
      await supabase
        .from('community_members')
        .insert({ community_id: created.id as string, user_id: creatorId });
    } catch {
      // abaikan duplikat
    }
  }
  const [mc, pc] = await Promise.all([
    countMembers(created.id as string),
    countPosts(created.id as string),
  ]);
  return mapCommunity(created as CommunityRow, mc, pc, true);
};

/** Kirim laporan konten (post/komentar) ke antrean moderasi. */
export const reportContent = async (input: {
  targetType: 'post' | 'comment';
  targetId: string;
  reporterId: string;
  reason: string;
}): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  if (!isUuid(input.targetId)) {
    return { error: 'Target laporan tidak valid.' };
  }
  if (!isUuid(input.reporterId)) {
    return { error: 'Harus login untuk melapor.' };
  }
  const { error } = await supabase
    .from('community_reports')
    .insert({
      target_type: input.targetType,
      target_id: input.targetId,
      reporter_id: input.reporterId,
      reason: input.reason,
    });
  if (error) return { error: error.message };
  return { error: null };
};
