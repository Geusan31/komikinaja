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
  pdfUrl?: string | null;
  pdfFilename?: string | null;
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

const MAX_PDF_BYTES = 50 * 1024 * 1024;

const isImageFile = (file: File): boolean =>
  file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);

const isPdfFile = (file: File): boolean =>
  file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

const renderPdfToImages = async (pdfFile: File): Promise<File[]> => {
  const pdfjsLib = await import('pdfjs-dist');
  // Worker via Vite URL (lazy, hanya saat ada PDF).
  if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).toString();
    } catch {
      /* fallback tanpa worker */
    }
  }

  const loadingTask = pdfjsLib.getDocument({ data: await pdfFile.arrayBuffer() });
  const pdf = await loadingTask.promise;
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
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    await page.render({ canvasContext: ctx, canvas, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal render halaman PDF.'))),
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
  const comicId = data.id as string;

  return { data: comicId, error: null };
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

  if (input.coverFile && oldCoverPath) {
    try { await supabase.storage.from(BUCKET).remove([oldCoverPath]); } catch { /* best-effort */ }
  }
  return { error: null };
};

/** Hapus komik beserta chapter terkait & berkas Storage (F10 — mode kelola). */
export const deleteComic = async (comicId: string): Promise<{ error: string | null }> => {
  const localList = readLocalComics();
  if (localList.some((c) => c.id === comicId) || !supabase) {
    writeLocalComics(localList.filter((c) => c.id !== comicId));
    return { error: null };
  }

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

  const { error } = await supabase
    .from('comics')
    .delete()
    .eq('id', comicId)
    .eq('author_id', userId);
  if (error) return { error: error.message };

  if (paths.length > 0) {
    try { await supabase.storage.from(BUCKET).remove(paths); } catch { /* best-effort */ }
  }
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
): Promise<{ error: string | null; pdfError?: string | null }> => {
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
