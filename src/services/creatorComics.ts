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
  genres: string[];
  authorName: string;
  createdAt: string;
  /** Jumlah chapter nyata (dihitung dari relasi `chapters`). */
  chapterCount?: number;
  /** Rating & jumlah pembaca: hanya jika tersedia dari sumber nyata. */
  rating?: string;
  views?: string;
}

export interface CreatorChapter {
  id: string;
  number: number;
  title: string | null;
  pageCount: number;
  isPremium: boolean;
  priceCoins: number;
  pdfUrl: string | null;
  pdfFilename: string | null;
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
  chapters?: { id: string }[] | null;
}

const mapComic = (row: ComicRow): CreatorComic => ({
  id: row.id,
  authorId: row.author_id,
  title: row.title,
  description: row.description,
  coverUrl: row.cover_url,
  genres: row.genres ?? [],
  authorName: row.profiles?.username ?? 'Author',
  createdAt: row.created_at,
  chapterCount: row.chapters?.length ?? 0,
});

const COMIC_SELECT =
  'id, title, description, cover_url, genres, created_at, author_id, profiles(username), chapters(id)';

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

const MAX_PDF_BYTES = 50 * 1024 * 1024;

const isImageFile = (file: File): boolean =>
  file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);

const isPdfFile = (file: File): boolean =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

const renderPdfToImages = async (pdfFile: File): Promise<File[]> => {
  const pdfjsLib = await import('pdfjs-dist');
  // Worker di-resolve Vite lewat import `?url` (lazy, hanya saat ada PDF).
  // `new URL(..., import.meta.url)` tidak andal untuk specifier paket di dev,
  // jadi pakai `?url` agar aset worker benar-benar di-emit & bisa dimuat.
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  }

  let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>;
  try {
    const loadingTask = pdfjsLib.getDocument({ data: await pdfFile.arrayBuffer() });
    pdf = await loadingTask.promise;
  } catch (e) {
    throw new Error(
      `Gagal membuka PDF: ${pdfFile.name}. ${e instanceof Error ? e.message : ''}`.trim(),
      { cause: e },
    );
  }

  const out: File[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(1, 2000 / Math.max(baseViewport.width, baseViewport.height));
    const renderScale = Math.max(1, scale * 1.5); // kualitas teks lebih tajam
    const viewport = page.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    if (canvas.width < 1 || canvas.height < 1) {
      throw new Error(`Halaman ${p} PDF tidak valid (ukuran 0).`);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b && b.size > 0 ? resolve(b) : reject(new Error(`Gagal render halaman ${p} PDF.`))),
        'image/jpeg',
        0.9,
      );
    });
    out.push(new File([blob], `${pdfFile.name.replace(/\.pdf$/i, '')}-p${p}.jpg`, { type: 'image/jpeg' }));
  }
  return out;
};

const normalizePageFiles = async (
  files: File[],
): Promise<{ images: File[]; singlePdf: File | null }> => {
  const images: File[] = [];
  const pdfs = files.filter(isPdfFile);
  const singlePdf = files.length === 1 && pdfs.length === 1 ? files[0] : null;
  for (const file of files) {
    if (isPdfFile(file)) {
      if (file.size > MAX_PDF_BYTES) {
        throw new Error(`Ukuran PDF melebihi 50 MB: ${file.name}`);
      }
      const rendered = await renderPdfToImages(file);
      images.push(...rendered);
    } else if (isImageFile(file)) {
      images.push(file);
    } else {
      throw new Error(`File halaman harus berupa gambar atau PDF: ${file.name}`);
    }
  }
  return { images, singlePdf };
};
const MAX_DIM = 2000;
const generateChapterPdf = async (files: File[]): Promise<File | null> => {
  if (files.length === 0) return null;
  const { jsPDF } = await import('jspdf');

  const images: { dataUrl: string; width: number; height: number }[] = [];
  for (const file of files) {
    try {
      // Decode native (lebih hemat memori & hormati orientasi).
      let bitmap: ImageBitmap | null = null;
      if (typeof createImageBitmap === 'function') {
        try {
          bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
          bitmap = null;
        }
      }
      let source: CanvasImageSource;
      if (bitmap) {
        source = bitmap;
      } else {
        const url = URL.createObjectURL(file);
        try {
          source = await new Promise<HTMLImageElement>((resolve, reject) => {
            const i = new Image();
            i.onload = () => resolve(i);
            i.onerror = () => reject(new Error(`Gagal memuat gambar: ${file.name}`));
            i.src = url;
          });
        } finally {
          URL.revokeObjectURL(url);
        }
      }

      // Downscale ke maks MAX_DIM sisi panjang → PDF ringan.
      const sw = (source as { width: number }).width;
      const sh = (source as { height: number }).height;
      const scale = Math.min(1, MAX_DIM / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas tidak tersedia.');
      ctx.drawImage(source, 0, 0, w, h);
      if (bitmap) bitmap.close();

      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      images.push({ dataUrl, width: w, height: h });
    } catch (e) {
      throw new Error(e instanceof Error ? e.message : `Gagal memuat gambar: ${file.name}`, { cause: e });
    }
  }

  const first = images[0];
  const doc = new jsPDF({
    orientation: first.width >= first.height ? 'l' : 'p',
    unit: 'px',
    format: [first.width, first.height],
  });
  doc.addImage(first.dataUrl, 'JPEG', 0, 0, first.width, first.height);
  for (let i = 1; i < images.length; i++) {
    const im = images[i];
    doc.addPage([im.width, im.height], im.width >= im.height ? 'l' : 'p');
    doc.addImage(im.dataUrl, 'JPEG', 0, 0, im.width, im.height);
  }

  const blob = doc.output('blob');
  const name = `chapter-${Date.now()}.pdf`;
  return new File([blob], name, { type: 'application/pdf' });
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
    .select('cover_url, author_id')
    .eq('id', comicId)
    .maybeSingle();
  if (fetchErr || !comic) return { error: fetchErr?.message ?? 'Komik tidak ditemukan.' };
  if (comic.author_id !== userId) return { error: 'Bukan pemilik komik.' };

  // Kumpulkan path berkas Storage untuk dibersihkan (best-effort).
  const { data: chapters } = await supabase
    .from('chapters')
    .select('id, pdf_path, chapter_pages(image_path)')
    .eq('comic_id', comicId);

  const paths: string[] = [];
  const coverPath = extractStoragePath(comic.cover_url as string | null);
  if (coverPath) paths.push(coverPath);
  for (const ch of chapters ?? []) {
    const c = ch as { pdf_path?: string | null; chapter_pages?: { image_path: string }[] };
    if (c.pdf_path) paths.push(c.pdf_path);
    for (const pg of c.chapter_pages ?? []) {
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
    .select('id, number, title, is_premium, price_coins, pdf_path, pdf_filename, chapter_pages(id)')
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
    pdfUrl: row.pdf_path ? publicUrl(row.pdf_path) : null,
    pdfFilename: row.pdf_filename ?? null,
  }));
};

/** Buat komik baru (opsional unggah sampul & lampiran PDF). Mengembalikan id komik. */
export const createComic = async (input: {
  title: string;
  description: string;
  genres: string[];
  coverFile?: File | null;
}): Promise<{ data: string | null; error: string | null }> => {
  if (!supabase) return { data: null, error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { data: null, error: 'Harus login sebagai author.' };
  if (!input.title.trim()) return { data: null, error: 'Judul tidak boleh kosong.' };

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

  return { data: comicId, error: null };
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
): Promise<{ error: string | null; pdfError?: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  if (!Number.isFinite(input.number)) return { error: 'Nomor chapter tidak valid.' };
  if (input.pageFiles.length === 0) return { error: 'Pilih minimal satu gambar halaman.' };

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  // Normalisasi: gambar langsung, PDF dirender jadi gambar.
  let images: File[];
  let singlePdf: File | null;
  try {
    const normalized = await normalizePageFiles(input.pageFiles);
    images = normalized.images;
    singlePdf = normalized.singlePdf;
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Gagal memproses file halaman.' };
  }
  if (images.length === 0) return { error: 'Pilih minimal satu gambar halaman.' };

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

  // Unggah semua halaman (gambar), urutkan sesuai urutan berkas yang dipilih.
  try {
    const rows: { chapter_id: string; page_number: number; image_path: string }[] = [];
    for (let i = 0; i < images.length; i++) {
      const path = await uploadToStorage(userId, 'pages', images[i]);
      rows.push({ chapter_id: chapterId, page_number: i + 1, image_path: path });
    }
    const { error: pagesErr } = await supabase.from('chapter_pages').insert(rows);
    if (pagesErr) return { error: pagesErr.message };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Gagal unggah halaman.' };
  }

  // PDF chapter: pakai PDF asli bila input tunggal PDF, selain itu generate dari gambar.
  let pdfError: string | null = null;
  try {
    let pdfFile: File | null = null;
    if (singlePdf) {
      pdfFile = singlePdf;
    } else {
      pdfFile = await generateChapterPdf(images);
    }
    if (pdfFile) {
      const path = await uploadToStorage(userId, 'pdfs', pdfFile);
      const { error: updErr } = await supabase
        .from('chapters')
        .update({ pdf_path: path, pdf_filename: pdfFile.name })
        .eq('id', chapterId);
      if (updErr) {
        try { await supabase.storage.from(BUCKET).remove([path]); } catch { /* best-effort */ }
        pdfError = updErr.message;
      }
    }
  } catch (e) {
    pdfError = e instanceof Error ? e.message : 'Gagal membuat PDF chapter.';
  }

  return { error: null, pdfError };
};

/** Hapus satu chapter beserta halaman & berkas Storage-nya (best-effort). */
export const deleteChapter = async (chapterId: string): Promise<{ error: string | null }> => {
  if (!supabase) return { error: 'Supabase belum dikonfigurasi.' };
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) return { error: 'Harus login sebagai author.' };

  const { data: chapter, error: fetchErr } = await supabase
    .from('chapters')
    .select('id, pdf_path, comic_id, chapter_pages(image_path), comics(author_id)')
    .eq('id', chapterId)
    .maybeSingle();
  if (fetchErr || !chapter) return { error: fetchErr?.message ?? 'Chapter tidak ditemukan.' };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = chapter as any;
  if (row.comics?.author_id !== userId) return { error: 'Bukan pemilik komik.' };

  const paths: string[] = [];
  if (row.pdf_path) paths.push(row.pdf_path);
  for (const pg of (row.chapter_pages as { image_path: string }[] | null) ?? []) {
    if (pg.image_path) paths.push(pg.image_path);
  }

  const { error: delErr } = await supabase
    .from('chapters')
    .delete()
    .eq('id', chapterId);
  if (delErr) return { error: delErr.message };

  if (paths.length > 0) {
    try { await supabase.storage.from(BUCKET).remove(paths); } catch { /* best-effort */ }
  }
  return { error: null };
};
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
    .select('id, number, title, is_premium, price_coins, pdf_path, pdf_filename, chapter_pages(id)')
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
    pdfUrl: row.pdf_path ? publicUrl(row.pdf_path) : null,
    pdfFilename: row.pdf_filename ?? null,
  };
};
