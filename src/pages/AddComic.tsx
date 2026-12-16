import React, { useState, useEffect } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { Button } from '../components/Button';
import { Input, Textarea } from '../components/Input';
import { Plus, Info, Eye, Pencil, Trash2, Lock, Coins, Check } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { categories } from '../data/dummy';
import {
  createComic,
  updateComic,
  deleteComic,
  addChapter,
  deleteChapter,
  getCreatorComic,
  listMyComics,
  type CreatorComic,
  type CreatorChapter,
} from '../services/creatorComics';

const genreOptions = categories.filter((c) => c !== 'ALL');

export const AddComic: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const comicParam = searchParams.get('comic');

  // Daftar karya milik author (memudahkan akses mode kelola pada prototipe)
  const [myComics, setMyComics] = useState<CreatorComic[]>([]);

  // Fase 1 — data komik (juga dipakai untuk edit metadata pada mode kelola F10)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  // Fase 2 — chapter + opsi Chapter Premium berlabel DEMO (F09/F10)
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [chapters, setChapters] = useState<CreatorChapter[]>([]);
  const [chNumber, setChNumber] = useState('1');
  const [chTitle, setChTitle] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [priceCoins, setPriceCoins] = useState('10');
  const [pageFiles, setPageFiles] = useState<File[]>([]);

  // Kontrol mode kelola (Edit metadata & konfirmasi hapus komik)
  const [showEditMeta, setShowEditMeta] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [chapterToDelete, setChapterToDelete] = useState<string | null>(null);
  const [deletingChapter, setDeletingChapter] = useState(false);

  const [loadedComicParam, setLoadedComicParam] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [chapterPdfWarn, setChapterPdfWarn] = useState('');

  const refreshMyComics = async () => {
    const { data } = await listMyComics();
    setMyComics(data);
  };

  useEffect(() => {
    let cancelled = false;
    listMyComics().then(({ data }) => {
      if (!cancelled) setMyComics(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mode kelola: muat komik yang sudah ada (?comic=<uuid>).
  useEffect(() => {
    if (!comicParam) return;
    let cancelled = false;
    getCreatorComic(comicParam).then(({ data, chapters: ch }) => {
      if (cancelled) return;
      if (data) {
        setCreatedId(data.id);
        setTitle(data.title);
        setGenres(data.genres);
        setDescription(data.description ?? '');
        setCoverPreview(data.coverUrl ?? null);
        setCoverFile(null);
        setChapters(ch);
        setShowEditMeta(false);
        setConfirmDelete(false);
        if (ch.length > 0) {
          setChNumber(String(Math.max(...ch.map((c) => c.number)) + 1));
        } else {
          setChNumber('1');
        }
      } else {
        setError(t('detail.notFound'));
      }
      setLoadedComicParam(comicParam);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comicParam]);

  const loadingComic = Boolean(comicParam && loadedComicParam !== comicParam);

  const toggleGenre = (g: string) =>
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setCoverFile(file);
    if (coverPreview && coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview);
    setCoverPreview(file ? URL.createObjectURL(file) : null);
  };

  const handlePagesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Urutkan per nama agar hasil prediktabel bila penamaan file bernomor (01, 02, ...).
    files.sort((a, b) => a.name.localeCompare(b.name));
    setPageFiles(files);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setChapterPdfWarn('');
    setSubmitting(true);
    const { data, error: err } = await createComic({ title, description, genres, coverFile });
    setSubmitting(false);
    if (err || !data) {
      setError(err || 'Gagal membuat komik.');
      return;
    }
    setCreatedId(data);
    setSearchParams({ comic: data });
    setSuccess(t('addComic.created'));
    setChapters([]);
    setChNumber('1');
    await refreshMyComics();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdId) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    const { error: err } = await updateComic(createdId, { title, description, genres, coverFile });
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    setSuccess(t('addComic.metadataSaved'));
    setShowEditMeta(false);
    await refreshMyComics();
  };

  const handleDeleteComic = async () => {
    if (!createdId) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    const { error: err } = await deleteComic(createdId);
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    setCreatedId(null);
    setTitle('');
    setDescription('');
    setGenres([]);
    setCoverFile(null);
    setCoverPreview(null);
    setChapters([]);
    setConfirmDelete(false);
    setSearchParams({});
    await refreshMyComics();
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!createdId) return;
    setError('');
    setSuccess('');
    setDeletingChapter(true);
    const { error: err } = await deleteChapter(chapterId);
    setDeletingChapter(false);
    setChapterToDelete(null);
    if (err) {
      setError(err);
      return;
    }
    setChapters((prev) => prev.filter((c) => c.id !== chapterId));
    setSuccess(t('addComic.chapterDeleted'));
    await refreshMyComics();
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdId) return;
    if (isPremium) {
      const price = Number(priceCoins);
      if (!Number.isFinite(price) || price < 1) {
        setError(t('addComic.priceInvalid'));
        return;
      }
    }
    setError('');
    setSuccess('');
    setChapterPdfWarn('');
    setSubmitting(true);
    const { error: err, pdfError } = await addChapter(createdId, {
      number: Number(chNumber),
      title: chTitle,
      isPremium,
      priceCoins: isPremium ? Number(priceCoins || 10) : 0,
      pageFiles,
    });
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    setSuccess(t('addComic.successChapter'));
    if (pdfError) setChapterPdfWarn(pdfError);
    setChNumber(String(Number(chNumber) + 1));
    setChTitle('');
    setIsPremium(false);
    setPriceCoins('10');
    setPageFiles([]);
    const { chapters: updated } = await getCreatorComic(createdId);
    setChapters(updated);
    await refreshMyComics();
  };

  const startNewComic = () => {
    setCreatedId(null);
    setTitle('');
    setDescription('');
    setGenres([]);
    setCoverFile(null);
    setCoverPreview(null);
    setChapters([]);
    setError('');
    setSuccess('');
    setChapterPdfWarn('');
    setSearchParams({});
  };

  const inManageMode = Boolean(createdId);

  if (loadingComic) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-12">
          <div className="h-10 bg-surface rounded w-1/3 animate-pulse mb-8"></div>
          <div className="h-64 bg-surface rounded-xl animate-pulse"></div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col items-center">
        {/* Header halaman — selaras antara mode Buat Baru vs Mode Kelola (F10) */}
        <div className="w-full flex flex-wrap items-center justify-between mb-6 gap-3">
          <div className="flex flex-col text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Studio Kreator • {inManageMode ? 'Tahap 2 / Kelola' : 'Tahap 1 / Buat Karya'}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold font-heading text-ink">
              {inManageMode ? t('addComic.manageTitle') : t('addComic.title')}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {inManageMode && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={startNewComic}>
                  <Plus size={15} aria-hidden="true" /> {t('addComic.title')}
                </Button>
                <Link
                  to={`/comic/${createdId}`}
                  className="px-4 py-2 min-h-10 border-2 border-primary text-ink rounded-lg text-xs sm:text-sm font-bold hover:bg-primary hover:text-white transition-colors flex items-center gap-1.5"
                >
                  <Eye size={16} aria-hidden="true" /> {t('addComic.viewComic')}
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Shortcut karya tersimpan agar author/penguji mudah berpindah ke Mode Kelola */}
        {myComics.length > 0 && (
          <div className="w-full mb-6 bg-surface/60 border border-[var(--color-line)] rounded-xl p-4 text-left">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Karya Tersimpan ({myComics.length})
              </span>
              {inManageMode && (
                <span className="text-xs text-ink-muted">Pilih karya lain untuk dikelola</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {myComics.map((item) => {
                const active = item.id === createdId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSearchParams({ comic: item.id })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary text-white border-primary'
                        : 'bg-background text-ink border-[var(--color-line)] hover:border-primary'
                    }`}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="w-full text-red-500 text-sm mb-4 text-left bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 font-medium">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="w-full text-emerald-600 text-sm mb-4 text-left bg-emerald-500/15 border border-emerald-500/30 rounded-lg px-4 py-3 font-medium">
            {success}
          </p>
        )}
        {chapterPdfWarn && (
          <p role="status" className="w-full text-amber-700 text-sm mb-4 text-left bg-amber-500/15 border border-amber-500/30 rounded-lg px-4 py-3 font-medium">
            {t('addComic.pdfFailed')}
            <span className="block mt-1 text-xs opacity-80">{chapterPdfWarn}</span>
          </p>
        )}

        {/* ===================== Fase 1: Detail komik baru ===================== */}
        {!inManageMode ? (
          <form onSubmit={handleCreate} className="w-full flex flex-col gap-6 text-ink">
            <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-left">
              <Info size={18} className="text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-ink-muted">{t('addComic.step1Notice')}</p>
            </div>
            {/* Cover upload */}
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <label htmlFor="cover" className="w-40 h-56 rounded-xl overflow-hidden shadow-xl bg-surface cursor-pointer shrink-0 relative group border border-[var(--color-line)]">
                <img
                  src={coverPreview || '/assets/Poster_2.jpeg'}
                  alt={t('addComic.cover')}
                  className="w-full h-full object-cover group-hover:brightness-75 transition-all"
                />
                <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="bg-white px-3 py-1 rounded-full shadow text-sm font-bold text-[#1F2544]">
                    {t('addComic.changeCover')}
                  </span>
                </span>
              </label>
              <input id="cover" type="file" accept="image/*" onChange={handleCoverChange} className="sr-only" />

              <div className="flex-1 w-full flex flex-col gap-4">
                <Input
                  id="judul"
                  type="text"
                  label={t('addComic.titleField')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="bg-surface border border-[var(--color-line)]"
                  required
                />
              </div>
            </div>

            <Textarea
              id="deskripsi"
              label={t('addComic.description')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-surface border border-[var(--color-line)]"
            />

            <div className="flex flex-col gap-2 text-left">
              <span className="font-bold text-base text-ink">{t('addComic.genre')}</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('addComic.genre')}>
                {genreOptions.map((g) => (
                  <Button
                    key={g}
                    type="button"
                    variant={genres.includes(g) ? 'chipActive' : 'chip'}
                    size="sm"
                    pill
                    onClick={() => toggleGenre(g)}
                    aria-pressed={genres.includes(g)}
                  >
                    {g}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <Button
                type="submit"
                disabled={submitting || !title.trim()}
                size="lg"
                className="px-10"
              >
                {submitting ? t('common.loading') : t('addComic.createComic')}
              </Button>
            </div>
          </form>
        ) : (
          /* ===================== Fase 2: Mode Kelola Metadata + Tambah Chapter ===================== */
          <div className="w-full flex flex-col gap-8">
            {/* Ringkasan & aksi Edit/Hapus metadata komik (F10) */}
            <section className="w-full bg-surface border border-[var(--color-line)] rounded-xl p-5 flex flex-col gap-4 text-left">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={coverPreview || '/assets/Poster_1.jpeg'}
                    alt={title}
                    className="w-16 h-22 rounded-lg object-cover border border-[var(--color-line)] shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold font-heading text-ink truncate">{title}</h2>
                    <p className="text-xs text-ink-muted line-clamp-2 mt-0.5">
                      {description || 'Belum ada deskripsi komik.'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {genres.map((g) => (
                        <span
                          key={g}
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-background border border-[var(--color-line)] text-ink"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowEditMeta((v) => !v);
                      setConfirmDelete(false);
                    }}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    {t('addComic.editMetadata')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setConfirmDelete((v) => !v);
                      setShowEditMeta(false);
                    }}
                    className="border-red-500/40 text-red-500 hover:bg-red-500 hover:text-white"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    {t('addComic.deleteComic')}
                  </Button>
                </div>
              </div>

              {confirmDelete && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm font-medium text-red-500">
                    {t('addComic.deleteConfirm')}
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDelete(false)}
                    >
                      {t('addComic.deleteCancel')}
                    </Button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleDeleteComic}
                      className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {t('addComic.confirmDelete')}
                    </button>
                  </div>
                </div>
              )}

              {showEditMeta && (
                <form
                  onSubmit={handleUpdateMetadata}
                  className="pt-4 border-t border-[var(--color-line)] flex flex-col gap-4"
                >
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <label
                      htmlFor="edit-cover"
                      className="w-28 h-40 rounded-lg overflow-hidden bg-background border border-[var(--color-line)] cursor-pointer shrink-0 relative group"
                    >
                      <img
                        src={coverPreview || '/assets/Poster_1.jpeg'}
                        alt={t('addComic.cover')}
                        className="w-full h-full object-cover group-hover:brightness-75 transition-all"
                      />
                      <span className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="bg-white px-2 py-1 rounded text-[11px] font-bold text-[#1F2544]">
                          {t('addComic.changeCover')}
                        </span>
                      </span>
                    </label>
                    <input
                      id="edit-cover"
                      type="file"
                      accept="image/*"
                      onChange={handleCoverChange}
                      className="sr-only"
                    />
                    <div className="flex-1 w-full flex flex-col gap-3">
                      <Input
                        id="edit-judul"
                        type="text"
                        label={t('addComic.titleField')}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="bg-background border border-[var(--color-line)]"
                        required
                      />
                      <Textarea
                        id="edit-deskripsi"
                        label={t('addComic.description')}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="bg-background border border-[var(--color-line)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2" role="group" aria-label={t('addComic.genre')}>
                    {genreOptions.map((g) => (
                      <Button
                        key={g}
                        type="button"
                        variant={genres.includes(g) ? 'chipActive' : 'chip'}
                        size="sm"
                        pill
                        onClick={() => toggleGenre(g)}
                        aria-pressed={genres.includes(g)}
                      >
                        {g}
                      </Button>
                    ))}
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowEditMeta(false)}
                    >
                      {t('addComic.deleteCancel')}
                    </Button>
                    <Button type="submit" size="sm" disabled={submitting || !title.trim()}>
                      <Check size={15} aria-hidden="true" />
                      {t('addComic.saveMetadata')}
                    </Button>
                  </div>
                </form>
              )}
            </section>

            <div className="bg-surface/70 border border-[var(--color-line)] rounded-xl p-4 flex items-start gap-3 text-left">
              <Info size={20} className="text-ink shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-ink-muted">{t('addComic.chapterHint')}</p>
            </div>

            <h2 className="text-xl font-bold text-ink text-left">
              {t('addComic.chapterSection')} — {title}
            </h2>

            <form onSubmit={handleAddChapter} className="w-full flex flex-col gap-5 text-ink text-left">
              <div className="flex flex-col sm:flex-row gap-4">
                <Input
                  id="chNumber"
                  type="number"
                  min={1}
                  step={1}
                  label={t('addComic.chapterNumber')}
                  value={chNumber}
                  onChange={(e) => setChNumber(e.target.value)}
                  containerClassName="sm:w-40"
                  className="bg-surface border border-[var(--color-line)]"
                  required
                />
                <Input
                  id="chTitle"
                  type="text"
                  label={t('addComic.chapterTitle')}
                  value={chTitle}
                  onChange={(e) => setChTitle(e.target.value)}
                  containerClassName="flex-1"
                  className="bg-surface border border-[var(--color-line)]"
                />
              </div>

              {/* Opsi Chapter Premium */}
              <div className="bg-surface border border-[var(--color-line)] rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="isPremium" className="flex items-start gap-3 cursor-pointer">
                    <input
                      id="isPremium"
                      type="checkbox"
                      checked={isPremium}
                      onChange={(e) => setIsPremium(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-primary cursor-pointer"
                    />
                    <span className="flex flex-col">
                      <span className="font-bold text-sm text-ink flex items-center gap-2">
                        <Lock size={14} aria-hidden="true" />
                        {t('addComic.isPremium')}
                      </span>
                      <span className="text-xs text-ink-muted mt-0.5">
                        {t('addComic.priceCoinsHelp')}
                      </span>
                    </span>
                  </label>
                </div>

                {isPremium && (
                  <div className="pl-7 pt-1 max-w-xs">
                    <Input
                      id="priceCoins"
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      label={t('addComic.priceCoins')}
                      value={priceCoins}
                      onChange={(e) => setPriceCoins(e.target.value)}
                      className="bg-background border border-[var(--color-line)]"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="pages" className="font-bold text-sm text-ink">
                  {t('addComic.pageFiles')}
                </label>
                <input
                  id="pages"
                  type="file"
                  accept="image/*,.pdf"
                  multiple
                  onChange={handlePagesChange}
                  className="block w-full text-sm text-ink-muted file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:bg-primary file:text-white file:font-bold hover:file:bg-primary-hover file:cursor-pointer"
                />
                <p className="text-xs text-ink-muted">{t('addComic.pageOrderHint')}</p>
                {pageFiles.length > 0 && (
                  <ul className="text-sm text-ink-muted flex flex-col gap-1 mt-1">
                    {pageFiles.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center gap-2">
                        <span className="text-ink font-bold">{i + 1}.</span> {f.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={submitting || pageFiles.length === 0}
                  size="lg"
                >
                  <Plus size={18} aria-hidden="true" />
                  {submitting ? t('common.loading') : t('addComic.addChapter')}
                </Button>
              </div>
            </form>


            {/* Daftar chapter yang sudah ditambahkan */}
            <div className="w-full text-left">
              <h3 className="font-bold text-lg text-ink mb-3">{t('addComic.existingChapters')}</h3>
              {chapters.length === 0 ? (
                <p className="text-sm text-ink-muted">{t('addComic.noChapters')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {chapters.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 bg-surface border border-[var(--color-line)] rounded-lg px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink">
                          {t('addComic.chapterWord')} {c.number}
                          {c.title ? ` — ${c.title}` : ''}
                        </span>
                        <span className="text-xs text-ink-muted">
                          ({c.pageCount} {t('addComic.pagesUnit')})
                        </span>
                        {c.isPremium && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[11px] font-bold text-amber-600 dark:text-amber-300">
                            <Coins size={11} aria-hidden="true" />
                            {t('addComic.premiumBadge')} · {c.priceCoins}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Link
                          to={`/read/${createdId}/${c.number}`}
                          className="text-sm font-bold text-ink hover:underline flex items-center gap-1"
                        >
                          <Eye size={16} aria-hidden="true" /> {t('addComic.readChapter')}
                        </Link>
                        {chapterToDelete === c.id ? (
                          <span className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setChapterToDelete(null)}
                              disabled={deletingChapter}
                              className="text-xs font-semibold text-ink-muted hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {t('common.back')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChapter(c.id)}
                              disabled={deletingChapter}
                              className="text-xs font-bold text-red-600 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {deletingChapter ? t('common.loading') : t('addComic.deleteChapterConfirm')}
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setChapterToDelete(c.id)}
                            aria-label={t('addComic.deleteChapter')}
                            title={t('addComic.deleteChapter')}
                            className="p-1.5 rounded-md text-red-600 hover:bg-red-500/10 cursor-pointer"
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="w-full flex justify-between items-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/')}
              >
                {t('addComic.done')}
              </Button>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};
