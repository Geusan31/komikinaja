import { supabase } from './supabase';

/**
 * Service untuk karya komik author (tabel comics/chapters/chapter_pages
 * + bucket Storage `komikinaja-media`).
 *
 * ID memakai UUID atau prefix `local-` sehingga selalu bisa dibedakan dari
 * id Kitsu (numerik). Gunakan `isKitsuId` untuk membedakan sumber di halaman detail/mode baca.
 *
 * Saat Supabase belum dikonfigurasi (mode prototipe lokal/guest), service ini
 * menggunakan penyimpanan `localStorage` beserta karya kreator contoh agar seluruh
 * Hero-Flow (F01–F10) dapat diuji secara interaktif tanpa login/izin khusus.
 */

const BUCKET = 'komikinaja-media';
const LOCAL_COMICS_KEY = 'komikinaja_local_creator_comics_v1';

/** id Kitsu selalu berupa angka; UUID/lokal karya author tidak. */
export const isKitsuId = (id: string): boolean => /^\d+$/.test(id);

export interface CreatorComic {
  id: string;
  authorId: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  genres: string[];
  authorName: string;
  createdAt: string;
  rating?: string;
  views?: string;
  chapterCount?: number;
}

export interface CreatorChapter {
  id: string;
  number: number;
  title: string | null;
  pageCount: number;
  isPremium: boolean;
  priceCoins: number;
}

interface LocalStoredChapter extends CreatorChapter {
  pages: string[];
}

interface LocalStoredComic extends CreatorComic {
  chapters: LocalStoredChapter[];
}

interface ComicRow {
  id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  genres: string[] | null;
  created_at: string;
  author_id: string;
  profiles: { username: string | null } | null;
}

const SEEDED_DEMO_COMICS: LocalStoredComic[] = [
  {
    id: 'local-senja-nusantara',
    authorId: 'demo-author-1',
    title: 'Senja di Pelabuhan Nusantara',
    description:
      'Kisah petualangan Raka, pelukis muda yang menemukan kompas tua peninggalan kakeknya dan membuka gerbang menuju pulau-pulau legenda di Nusantara.',
    coverUrl: '/assets/Poster_1.jpeg',
    genres: ['ACTION', 'FANTASY', 'DRAMA'],
    authorName: 'Studio Kicau',
    createdAt: '2026-12-01T08:00:00Z',
    rating: '4.9',
    views: '18.4K',
    chapterCount: 4,
    chapters: [
      {
        id: 'local-senja-ch-1',
        number: 1,
        title: 'Kompas dari Dermaga Utara',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_1.jpeg', '/assets/Poster_2.jpeg', '/assets/Poster_3.jpeg'],
      },
      {
        id: 'local-senja-ch-2',
        number: 2,
        title: 'Bayangan di Balik Kabut',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_4.jpeg', '/assets/Poster_5.jpeg', '/assets/Poster_6.jpeg'],
      },
      {
        id: 'local-senja-ch-3',
        number: 3,
        title: 'Janji Sang Penjaga Mercusuar',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_7.jpeg', '/assets/Poster_8.jpeg', '/assets/Poster_9.jpeg'],
      },
      {
        id: 'local-senja-ch-4',
        number: 4,
        title: 'Gerbang Langit Timur (Bonus DEMO)',
        pageCount: 3,
        isPremium: true,
        priceCoins: 10,
        pages: ['/assets/Poster_10.jpeg', '/assets/Poster_11.jpeg', '/assets/Poster_12.jpeg'],
      },
    ],
  },
  {
    id: 'local-kopi-malam-bandung',
    authorId: 'demo-author-2',
    title: 'Kopi Malam di Sudut Bandung',
    description:
      'Slice of life hangat tentang kedai kopi kecil yang hanya buka selepas senja, tempat para mahasiswa dan seniman bertukar cerita.',
    coverUrl: '/assets/Poster_5.jpeg',
    genres: ['ROMANCE', 'SLICE OF LIFE', 'COMEDY'],
    authorName: 'Aris & Nadia',
    createdAt: '2026-12-03T10:00:00Z',
    rating: '4.8',
    views: '12.1K',
    chapterCount: 3,
    chapters: [
      {
        id: 'local-kopi-ch-1',
        number: 1,
        title: 'Seduhan Pertama Pukul Tujuh',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_5.jpeg', '/assets/Poster_6.jpeg', '/assets/Poster_7.jpeg'],
      },
      {
        id: 'local-kopi-ch-2',
        number: 2,
        title: 'Hujan di Jalan Braga',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_8.jpeg', '/assets/Poster_9.jpeg', '/assets/Poster_10.jpeg'],
      },
      {
        id: 'local-kopi-ch-3',
        number: 3,
        title: 'Sketsa di Atas Tisu',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_11.jpeg', '/assets/Poster_12.jpeg', '/assets/Poster_13.jpeg'],
      },
    ],
  },
  {
    id: 'local-penjaga-aksara',
    authorId: 'demo-author-3',
    title: 'Penjaga Aksara Terakhir',
    description:
      'Di dunia ketika tulisan tangan dilarang, seorang kurir muda menyimpan kitab bergambar yang mampu menghidupkan kembali ingatan kota.',
    coverUrl: '/assets/Poster_9.jpeg',
    genres: ['ACTION', 'MYSTERY', 'FANTASY'],
    authorName: 'Geusan Artworks',
    createdAt: '2026-12-05T14:00:00Z',
    rating: '4.9',
    views: '9.7K',
    chapterCount: 3,
    chapters: [
      {
        id: 'local-aksara-ch-1',
        number: 1,
        title: 'Tinta yang Tak Boleh Kering',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_9.jpeg', '/assets/Poster_10.jpeg', '/assets/Poster_11.jpeg'],
      },
      {
        id: 'local-aksara-ch-2',
        number: 2,
        title: 'Menara Arsip Bawah Tanah',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_12.jpeg', '/assets/Poster_13.jpeg', '/assets/Poster_2.jpeg'],
      },
      {
        id: 'local-aksara-ch-3',
        number: 3,
        title: 'Babak Baru di Utara',
        pageCount: 3,
        isPremium: false,
        priceCoins: 0,
        pages: ['/assets/Poster_3.jpeg', '/assets/Poster_4.jpeg', '/assets/Poster_1.jpeg'],
      },
    ],
  },
];

const canUseStorage = (): boolean =>
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const readLocalComics = (): LocalStoredComic[] => {
  if (!canUseStorage()) return SEEDED_DEMO_COMICS;
  try {
    const raw = window.localStorage.getItem(LOCAL_COMICS_KEY);
    if (!raw) {
      window.localStorage.setItem(LOCAL_COMICS_KEY, JSON.stringify(SEEDED_DEMO_COMICS));
      return SEEDED_DEMO_COMICS;
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LocalStoredComic[]) : SEEDED_DEMO_COMICS;
  } catch {
    return SEEDED_DEMO_COMICS;
  }
};

const writeLocalComics = (comics: LocalStoredComic[]): void => {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(LOCAL_COMICS_KEY, JSON.stringify(comics));
  } catch {
    // Abaikan jika kuota penyimpanan penuh
  }
};

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });

const stripLocalChapters = (item: LocalStoredComic): CreatorComic => ({
  id: item.id,
  authorId: item.authorId,
  title: item.title,
  description: item.description,
  coverUrl: item.coverUrl,
  genres: item.genres,
  authorName: item.authorName,
  createdAt: item.createdAt,
  rating: item.rating ?? '4.8',
  views: item.views ?? '1.2K',
  chapterCount: item.chapters.length,
});

const mapComic = (row: ComicRow): CreatorComic => ({
  id: row.id,
  authorId: row.author_id,
  title: row.title,
  description: row.description,
  coverUrl: row.cover_url,
  genres: row.genres ?? [],
  authorName: row.profiles?.username ?? 'Author',
  createdAt: row.created_at,
  rating: '4.8',
  views: '2.4K',
});

const COMIC_SELECT =
  'id, title, description, cover_url, genres, created_at, author_id, profiles(username)';

/** Unggah satu berkas ke Storage dan kembalikan path-nya (bukan URL). */
const uploadToStorage = async (userId: string, folder: string, file: File): Promise<string> => {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase!.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return path;
};

/** Ubah path Storage menjadi URL publik. */
const publicUrl = (path: string): string =>
  supabase!.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

/** Daftar karya terbit (untuk section beranda & fallback banner F02). */
export const listPublishedComics = async (limit = 6): Promise<{ data: CreatorComic[]; error: boolean }> => {
  const localList = readLocalComics().map(stripLocalChapters);
  if (!supabase) return { data: localList.slice(0, limit), error: false };

  const { data, error } = await supabase
    .from('comics')
    .select(COMIC_SELECT)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { data: localList.slice(0, limit), error: false };
  const remote = (data ?? []).map((r) => mapComic(r as unknown as ComicRow));
  if (remote.length === 0) return { data: localList.slice(0, limit), error: false };
  return { data: remote, error: false };
};

/** Daftar karya milik author yang login (atau seluruh karya lokal saat mode prototipe). */
export const listMyComics = async (): Promise<{ data: CreatorComic[]; error: boolean }> => {
  if (!supabase) {
    return { data: readLocalComics().map(stripLocalChapters), error: false };
  }
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { data: readLocalComics().map(stripLocalChapters), error: false };

  const { data, error } = await supabase
    .from('comics')
    .select(COMIC_SELECT)
    .eq('author_id', userId)
    .order('created_at', { ascending: false });
  if (error) return { data: [], error: true };
  return { data: (data ?? []).map((r) => mapComic(r as unknown as ComicRow)), error: false };
};

/** Ambil satu komik karya creator lengkap dengan daftar chapter. */
export const getCreatorComic = async (
  id: string,
): Promise<{ data: CreatorComic | null; chapters: CreatorChapter[]; error: boolean }> => {
  const localMatch = readLocalComics().find((c) => c.id === id);
  if (localMatch || !supabase) {
    if (!localMatch) return { data: null, chapters: [], error: false };
    const chapters: CreatorChapter[] = [...localMatch.chapters]
      .sort((a, b) => a.number - b.number)
      .map((c) => ({
        id: c.id,
        number: c.number,
        title: c.title,
        pageCount: c.pages.length,
        isPremium: c.isPremium,
        priceCoins: c.priceCoins,
      }));
    return { data: stripLocalChapters(localMatch), chapters, error: false };
  }

  const { data: comicRow, error } = await supabase
    .from('comics')
    .select(COMIC_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) return { data: null, chapters: [], error: true };
  if (!comicRow) return { data: null, chapters: [], error: false };

  const chapters = await listChapters(id);
  return {
    data: { ...mapComic(comicRow as unknown as ComicRow), chapterCount: chapters.length },
    chapters,
    error: false,
  };
};

/** Daftar chapter satu komik (dengan jumlah halaman). */
export const listChapters = async (comicId: string): Promise<CreatorChapter[]> => {
  const localMatch = readLocalComics().find((c) => c.id === comicId);
  if (localMatch || !supabase) {
    if (!localMatch) return [];
    return [...localMatch.chapters]
      .sort((a, b) => a.number - b.number)
      .map((c) => ({
        id: c.id,
        number: c.number,
        title: c.title,
        pageCount: c.pages.length,
        isPremium: c.isPremium,
        priceCoins: c.priceCoins,
      }));
  }

  const { data } = await supabase
    .from('chapters')
    .select('id, number, title, is_premium, price_coins, chapter_pages(id)')
    .eq('comic_id', comicId)
    .order('number', { ascending: true });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((row: any) => ({
    id: row.id,
    number: Number(row.number),
    title: row.title,
    pageCount: row.chapter_pages?.length ?? 0,
    isPremium: Boolean(row.is_premium),
    priceCoins: Number(row.price_coins || 0),
  }));
};

/** Buat komik baru (opsional unggah sampul). Mengembalikan id komik. */
export const createComic = async (input: {
  title: string;
  description: string;
  genres: string[];
  coverFile?: File | null;
}): Promise<{ data: string | null; error: string | null }> => {
  if (!input.title.trim()) return { data: null, error: 'Judul tidak boleh kosong.' };

  if (!supabase) {
    const id = `local-${crypto.randomUUID().slice(0, 8)}`;
    let coverUrl: string | null = '/assets/Poster_2.jpeg';
    if (input.coverFile) {
      try {
        coverUrl = await fileToDataUrl(input.coverFile);
      } catch {
        coverUrl = URL.createObjectURL(input.coverFile);
      }
    }
    const nextComic: LocalStoredComic = {
      id,
      authorId: 'demo-author-local',
      title: input.title.trim(),
      description: input.description.trim() || null,
      coverUrl,
      genres: input.genres,
      authorName: 'Author Demo',
      createdAt: new Date().toISOString(),
      rating: '5.0',
      views: 'Baru',
      chapterCount: 0,
      chapters: [],
    };
    writeLocalComics([nextComic, ...readLocalComics()]);
    return { data: id, error: null };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { data: null, error: 'Harus login sebagai author.' };

  let coverUrl: string | null = null;
  if (input.coverFile) {
    try {
      const path = await uploadToStorage(userId, 'covers', input.coverFile);
      coverUrl = publicUrl(path);
    } catch (e) {
      return { data: null, error: e instanceof Error ? e.message : 'Gagal unggah sampul.' };
    }
  }

  const { data, error } = await supabase
    .from('comics')
    .insert({
      author_id: userId,
      title: input.title.trim(),
      description: input.description.trim() || null,
      cover_url: coverUrl,
      genres: input.genres,
    })
    .select('id')
    .single();

  if (error) return { data: null, error: error.message };
  return { data: data.id as string, error: null };
};

/** Perbarui metadata komik yang sudah ada (F10 — mode kelola). */
export const updateComic = async (
  comicId: string,
  input: {
    title: string;
    description: string;
    genres: string[];
    coverFile?: File | null;
  },
): Promise<{ error: string | null }> => {
  if (!input.title.trim()) return { error: 'Judul tidak boleh kosong.' };

  const localList = readLocalComics();
  const localIdx = localList.findIndex((c) => c.id === comicId);
  if (localIdx !== -1 || !supabase) {
    if (localIdx === -1) return { error: 'Komik tidak ditemukan.' };
    let coverUrl = localList[localIdx].coverUrl;
    if (input.coverFile) {
      try {
        coverUrl = await fileToDataUrl(input.coverFile);
      } catch {
        coverUrl = URL.createObjectURL(input.coverFile);
      }
    }
    localList[localIdx] = {
      ...localList[localIdx],
      title: input.title.trim(),
      description: input.description.trim() || null,
      genres: input.genres,
      coverUrl,
    };
    writeLocalComics(localList);
    return { error: null };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  const patch: Record<string, unknown> = {
    title: input.title.trim(),
    description: input.description.trim() || null,
    genres: input.genres,
  };

  if (input.coverFile) {
    try {
      const path = await uploadToStorage(userId, 'covers', input.coverFile);
      patch.cover_url = publicUrl(path);
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Gagal unggah sampul.' };
    }
  }

  const { error } = await supabase
    .from('comics')
    .update(patch)
    .eq('id', comicId)
    .eq('author_id', userId);
  if (error) return { error: error.message };
  return { error: null };
};

/** Hapus komik beserta chapter terkait (F10 — mode kelola). */
export const deleteComic = async (comicId: string): Promise<{ error: string | null }> => {
  const localList = readLocalComics();
  if (localList.some((c) => c.id === comicId) || !supabase) {
    writeLocalComics(localList.filter((c) => c.id !== comicId));
    return { error: null };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  const { error } = await supabase
    .from('comics')
    .delete()
    .eq('id', comicId)
    .eq('author_id', userId);
  if (error) return { error: error.message };
  return { error: null };
};

/** Tambah satu chapter beserta halaman-halamannya. */
export const addChapter = async (
  comicId: string,
  input: {
    number: number;
    title?: string;
    isPremium?: boolean;
    priceCoins?: number;
    pageFiles: File[];
  },
): Promise<{ error: string | null }> => {
  if (!Number.isFinite(input.number)) return { error: 'Nomor chapter tidak valid.' };
  if (input.pageFiles.length === 0) return { error: 'Pilih minimal satu gambar halaman.' };

  const localList = readLocalComics();
  const localIdx = localList.findIndex((c) => c.id === comicId);
  if (localIdx !== -1 || !supabase) {
    if (localIdx === -1) return { error: 'Komik tidak ditemukan.' };
    const pages: string[] = [];
    for (const file of input.pageFiles) {
      try {
        pages.push(await fileToDataUrl(file));
      } catch {
        pages.push(URL.createObjectURL(file));
      }
    }
    const newChapter: LocalStoredChapter = {
      id: `local-ch-${crypto.randomUUID().slice(0, 8)}`,
      number: input.number,
      title: input.title?.trim() || null,
      pageCount: pages.length,
      isPremium: Boolean(input.isPremium),
      priceCoins: input.isPremium ? Number(input.priceCoins || 10) : 0,
      pages,
    };
    const updatedChapters = [
      ...localList[localIdx].chapters.filter((ch) => ch.number !== input.number),
      newChapter,
    ].sort((a, b) => a.number - b.number);
    localList[localIdx] = {
      ...localList[localIdx],
      chapterCount: updatedChapters.length,
      chapters: updatedChapters,
    };
    writeLocalComics(localList);
    return { error: null };
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  const { data: chapterRow, error: chapterErr } = await supabase
    .from('chapters')
    .insert({
      comic_id: comicId,
      number: input.number,
      title: input.title?.trim() || null,
      is_premium: Boolean(input.isPremium),
      price_coins: input.isPremium ? Number(input.priceCoins || 10) : 0,
    })
    .select('id')
    .single();
  if (chapterErr) return { error: chapterErr.message };
  const chapterId = chapterRow.id as string;

  // Unggah semua halaman, urutkan sesuai urutan berkas yang dipilih.
  try {
    const rows: { chapter_id: string; page_number: number; image_path: string }[] = [];
    for (let i = 0; i < input.pageFiles.length; i++) {
      const path = await uploadToStorage(userId, 'pages', input.pageFiles[i]);
      rows.push({ chapter_id: chapterId, page_number: i + 1, image_path: path });
    }
    const { error: pagesErr } = await supabase.from('chapter_pages').insert(rows);
    if (pagesErr) return { error: pagesErr.message };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Gagal unggah halaman.' };
  }

  return { error: null };
};

/** Ambil URL publik halaman-halaman sebuah chapter (terurut). */
export const getChapterPages = async (chapterId: string): Promise<{ data: string[]; error: boolean }> => {
  for (const comic of readLocalComics()) {
    const ch = comic.chapters.find((c) => c.id === chapterId);
    if (ch) return { data: ch.pages, error: false };
  }
  if (!supabase) return { data: [], error: false };

  const { data, error } = await supabase
    .from('chapter_pages')
    .select('page_number, image_path')
    .eq('chapter_id', chapterId)
    .order('page_number', { ascending: true });
  if (error) return { data: [], error: true };
  return { data: (data ?? []).map((r) => publicUrl(r.image_path)), error: false };
};

/** Cari chapter berdasarkan nomor dalam suatu komik. */
export const findChapterByNumber = async (
  comicId: string,
  number: number,
): Promise<CreatorChapter | null> => {
  const localComic = readLocalComics().find((c) => c.id === comicId);
  if (localComic || !supabase) {
    const ch = localComic?.chapters.find((c) => c.number === number);
    if (!ch) return null;
    return {
      id: ch.id,
      number: ch.number,
      title: ch.title,
      pageCount: ch.pages.length,
      isPremium: ch.isPremium,
      priceCoins: ch.priceCoins,
    };
  }

  const { data } = await supabase
    .from('chapters')
    .select('id, number, title, is_premium, price_coins, chapter_pages(id)')
    .eq('comic_id', comicId)
    .eq('number', number)
    .maybeSingle();
  if (!data) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = data as any;
  return {
    id: row.id,
    number: Number(row.number),
    title: row.title,
    pageCount: row.chapter_pages?.length ?? 0,
    isPremium: Boolean(row.is_premium),
    priceCoins: Number(row.price_coins || 0),
  };
};
