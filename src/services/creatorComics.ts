import { supabase } from './supabase';

/**
 * Service untuk karya komik author (tabel comics/chapters/chapter_pages
 * + bucket Storage `komikinaja-media`).
 *
 * ID memakai UUID sehingga bisa dibedakan dari id Kitsu (numerik).
 * Gunakan `isKitsuId` untuk membedakan sumber di halaman detail/mode baca.
 */

const BUCKET = 'komikinaja-media';

/** id Kitsu selalu berupa angka; UUID karya author tidak. */
export const isKitsuId = (id: string): boolean => /^\d+$/.test(id);

export interface CreatorComic {
  id: string;
  authorId: string;
  title: string;
  description: string | null;
  coverUrl: string | null;
  pdfUrl: string | null;
  pdfFilename: string | null;
  genres: string[];
  authorName: string;
  createdAt: string;
}

export interface CreatorChapter {
  id: string;
  number: number;
  title: string | null;
  pageCount: number;
  isPremium: boolean;
  priceCoins: number;
}

interface ComicRow {
  id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  pdf_path: string | null;
  pdf_filename: string | null;
  genres: string[] | null;
  created_at: string;
  author_id: string;
  profiles: { username: string | null } | null;
}

const mapComic = (row: ComicRow): CreatorComic => ({
  id: row.id,
  authorId: row.author_id,
  title: row.title,
  description: row.description,
  coverUrl: row.cover_url,
  pdfUrl: row.pdf_path ? publicUrl(row.pdf_path) : null,
  pdfFilename: row.pdf_filename,
  genres: row.genres ?? [],
  authorName: row.profiles?.username ?? 'Author',
  createdAt: row.created_at,
});

const COMIC_SELECT =
  'id, title, description, cover_url, pdf_path, pdf_filename, genres, created_at, author_id, profiles(username)';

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

/** Validasi berkas PDF (tipe & ukuran). Kembalikan pesan error atau null. */
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const validatePdfFile = (file: File): string | null => {
  const nameOk = file.name.toLowerCase().endsWith('.pdf');
  const typeOk = file.type === 'application/pdf' || file.type === '' ; // beberapa browser tidak mengisi type
  if (!(nameOk || typeOk)) return 'Berkas harus berupa PDF.';
  if (file.size > MAX_PDF_BYTES) return 'Ukuran PDF melebihi 30 MB.';
  if (file.size === 0) return 'Berkas PDF kosong.';
  return null;
};

/** Ekstrak path Storage dari URL publik (best-effort). */
const extractStoragePath = (publicUrlValue: string | null): string | null => {
  if (!publicUrlValue) return null;
  const marker = `/${BUCKET}/`;
  const idx = publicUrlValue.indexOf(marker);
  if (idx === -1) return null;
  return publicUrlValue.slice(idx + marker.length);
};

/** Perbarui metadata komik milik author (judul, deskripsi, genre, sampul). */
export const updateComic = async (
  comicId: string,
  input: {
    title: string;
    description: string;
    genres: string[];
    coverFile?: File | null;
  },
): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };
  if (!input.title.trim()) return { error: 'Judul tidak boleh kosong.' };

  const { data: existing, error: fetchErr } = await supabase
    .from('comics')
    .select('cover_url, author_id')
    .eq('id', comicId)
    .maybeSingle();
  if (fetchErr || !existing) return { error: fetchErr?.message ?? 'Komik tidak ditemukan.' };
  if (existing.author_id !== userId) return { error: 'Bukan pemilik komik.' };

  let coverUrl: string | null = existing.cover_url as string | null;
  const oldCoverPath = extractStoragePath(coverUrl);

  if (input.coverFile) {
    try {
      const path = await uploadToStorage(userId, 'covers', input.coverFile);
      coverUrl = publicUrl(path);
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Gagal unggah sampul.' };
    }
  }

  const { error } = await supabase
    .from('comics')
    .update({
      title: input.title.trim(),
      description: input.description.trim() || null,
      genres: input.genres,
      cover_url: coverUrl,
    })
    .eq('id', comicId)
    .eq('author_id', userId);
  if (error) return { error: error.message };

  // Hapus sampul lama bila diganti
  if (input.coverFile && oldCoverPath) {
    try { await supabase.storage.from(BUCKET).remove([oldCoverPath]); } catch { /* best-effort */ }
  }
  return { error: null };
};

/** Hapus komik milik author beserta chapter, halaman, dan berkas Storage. */
export const deleteComic = async (comicId: string): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  const { data: comic, error: fetchErr } = await supabase
    .from('comics')
    .select('cover_url, pdf_path, author_id')
    .eq('id', comicId)
    .maybeSingle();
  if (fetchErr || !comic) return { error: fetchErr?.message ?? 'Komik tidak ditemukan.' };
  if (comic.author_id !== userId) return { error: 'Bukan pemilik komik.' };

  // Kumpulkan path berkas Storage untuk dibersihkan (best-effort).
  const { data: chapters } = await supabase
    .from('chapters')
    .select('id, chapter_pages(image_path)')
    .eq('comic_id', comicId);

  const paths: string[] = [];
  const coverPath = extractStoragePath(comic.cover_url as string | null);
  if (coverPath) paths.push(coverPath);
  if (comic.pdf_path) paths.push(comic.pdf_path as string);
  for (const ch of chapters ?? []) {
    for (const pg of (ch as { chapter_pages?: { image_path: string }[] }).chapter_pages ?? []) {
      if (pg.image_path) paths.push(pg.image_path);
    }
  }

  // Hapus baris DB (cascade chapters/pages) — RLS izinkan pemilik.
  const { error: delErr } = await supabase
    .from('comics')
    .delete()
    .eq('id', comicId)
    .eq('author_id', userId);
  if (delErr) return { error: delErr.message };

  // Bersihkan Storage (best-effort, setelah DB berhasil).
  if (paths.length > 0) {
    try { await supabase.storage.from(BUCKET).remove(paths); } catch { /* best-effort */ }
  }
  return { error: null };
};
export const setComicPdf = async (
  comicId: string,
  file: File | null,
): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  // Ambil state lama untuk hapus file lama (best-effort).
  const { data: existing } = await supabase
    .from('comics')
    .select('pdf_path, author_id')
    .eq('id', comicId)
    .maybeSingle();
  if (!existing) return { error: 'Komik tidak ditemukan.' };
  if (existing.author_id !== userId) return { error: 'Bukan pemilik komik.' };

  const oldPath = (existing.pdf_path as string | null) ?? null;

  if (file === null) {
    const { error } = await supabase
      .from('comics')
      .update({ pdf_path: null, pdf_filename: null })
      .eq('id', comicId);
    if (error) return { error: error.message };
    if (oldPath) {
      try { await supabase.storage.from(BUCKET).remove([oldPath]); } catch { /* best-effort */ }
    }
    return { error: null };
  }

  const pdfErr = validatePdfFile(file);
  if (pdfErr) return { error: pdfErr };

  let newPath: string;
  try {
    newPath = await uploadToStorage(userId, 'pdfs', file);
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Gagal unggah PDF.' };
  }

  const { error } = await supabase
    .from('comics')
    .update({ pdf_path: newPath, pdf_filename: file.name })
    .eq('id', comicId);
  if (error) {
    // rollback storage
    try { await supabase.storage.from(BUCKET).remove([newPath]); } catch { /* best-effort */ }
    return { error: error.message };
  }

  if (oldPath && oldPath !== newPath) {
    try { await supabase.storage.from(BUCKET).remove([oldPath]); } catch { /* best-effort */ }
  }
  return { error: null };
};

/** Daftar karya terbit (untuk section beranda). */
export const listPublishedComics = async (limit = 6): Promise<{ data: CreatorComic[]; error: boolean }> => {
  if (!supabase) return { data: [], error: false };
  const { data, error } = await supabase
    .from('comics')
    .select(COMIC_SELECT)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { data: [], error: true };
  return { data: (data ?? []).map((r) => mapComic(r as unknown as ComicRow)), error: false };
};

/** Daftar karya milik author yang login. */
export const listMyComics = async (): Promise<{ data: CreatorComic[]; error: boolean }> => {
  if (!supabase) return { data: [], error: false };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { data: [], error: false };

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
  if (!supabase) return { data: null, chapters: [], error: false };

  const { data: comicRow, error } = await supabase
    .from('comics')
    .select(COMIC_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) return { data: null, chapters: [], error: true };
  if (!comicRow) return { data: null, chapters: [], error: false };

  const chapters = await listChapters(id);
  return { data: mapComic(comicRow as unknown as ComicRow), chapters, error: false };
};

/** Daftar chapter satu komik (dengan jumlah halaman). */
export const listChapters = async (comicId: string): Promise<CreatorChapter[]> => {
  if (!supabase) return [];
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

/** Buat komik baru (opsional unggah sampul & lampiran PDF). Mengembalikan id komik. */
export const createComic = async (input: {
  title: string;
  description: string;
  genres: string[];
  coverFile?: File | null;
  pdfFile?: File | null;
}): Promise<{ data: string | null; error: string | null; pdfError?: string | null }> => {
  if (!supabase) return { data: null, error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { data: null, error: 'Harus login sebagai author.' };
  if (!input.title.trim()) return { data: null, error: 'Judul tidak boleh kosong.' };

  // Validasi lampiran PDF sebelum menyentuh DB, agar error jelas & tidak setengah jalan.
  if (input.pdfFile) {
    const pdfErr = validatePdfFile(input.pdfFile);
    if (pdfErr) return { data: null, error: pdfErr };
  }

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
  const comicId = data.id as string;

  // Lampiran PDF bersifat opsional & non-fatal: komik sudah tersimpan, PDF bisa diulang dari mode kelola.
  if (input.pdfFile) {
    const { error: pdfErr } = await setComicPdf(comicId, input.pdfFile);
    if (pdfErr) {
      return { data: comicId, error: null, pdfError: pdfErr };
    }
  }

  return { data: comicId, error: null, pdfError: null };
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
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  if (!Number.isFinite(input.number)) return { error: 'Nomor chapter tidak valid.' };
  if (input.pageFiles.length === 0) return { error: 'Pilih minimal satu gambar halaman.' };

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
  if (!supabase) return null;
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
