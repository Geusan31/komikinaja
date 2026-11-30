import React, { useState, useEffect } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { Button } from '../components/Button';
import { Input, Textarea } from '../components/Input';
import { Plus, Info, Eye, FileDown, Upload, Trash2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { categories } from '../data/dummy';
import {
  createComic,
  addChapter,
  getCreatorComic,
  setComicPdf,
  updateComic,
  deleteComic,
  type CreatorChapter,
} from '../services/creatorComics';

const genreOptions = categories.filter((c) => c !== 'ALL');

export const AddComic: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [searchParams] = useSearchParams();
  const comicParam = searchParams.get('comic');

  // Fase 1 — data komik
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genres, setGenres] = useState<string[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfName, setPdfName] = useState('');

  // Fase 2 — chapter
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [chapters, setChapters] = useState<CreatorChapter[]>([]);
  const [chNumber, setChNumber] = useState('1');
  const [chTitle, setChTitle] = useState('');
  const [pageFiles, setPageFiles] = useState<File[]>([]);
  const [chPremium, setChPremium] = useState(false);
  const [chPrice, setChPrice] = useState('10');

  // Lampiran PDF saat mode kelola (sudah tersimpan)
  const [storedPdfUrl, setStoredPdfUrl] = useState<string | null>(null);
  const [storedPdfName, setStoredPdfName] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const [loadingComic, setLoadingComic] = useState(Boolean(comicParam));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pdfWarning, setPdfWarning] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
        setCoverPreview(data.coverUrl);
        setStoredPdfUrl(data.pdfUrl);
        setStoredPdfName(data.pdfFilename);
        setChapters(ch);
        if (ch.length > 0) setChNumber(String(Math.max(...ch.map((c) => c.number)) + 1));
      } else {
        setError(t('detail.notFound'));
      }
      setLoadingComic(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comicParam]);

  const toggleGenre = (g: string) =>
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setCoverFile(file);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(file ? URL.createObjectURL(file) : null);
  };

  const handlePagesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    // Urutkan per nama agar hasil prediktabel bila penamaan file bernomor (01, 02, ...).
    files.sort((a, b) => a.name.localeCompare(b.name));
    setPageFiles(files);
  };

  const handlePdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setPdfFile(file);
    setPdfName(file ? file.name : '');
    // reset input value so re-selecting same file still fires change
    e.target.value = '';
  };

  const clearPdfSelection = () => {
    setPdfFile(null);
    setPdfName('');
  };

  const handleManagePdfUpload = async () => {
    if (!createdId || !pdfFile) return;
    setError('');
    setSuccess('');
    setPdfBusy(true);
    const { error: err } = await setComicPdf(createdId, pdfFile);
    setPdfBusy(false);
    if (err) { setError(err); return; }
    const { data } = await getCreatorComic(createdId);
    if (data) { setStoredPdfUrl(data.pdfUrl); setStoredPdfName(data.pdfFilename); }
    setPdfFile(null);
    setPdfName('');
    setSuccess(t('addComic.pdfUploaded'));
  };

  const handleManagePdfRemove = async () => {
    if (!createdId) return;
    setError('');
    setSuccess('');
    setPdfBusy(true);
    const { error: err } = await setComicPdf(createdId, null);
    setPdfBusy(false);
    if (err) { setError(err); return; }
    setStoredPdfUrl(null);
    setStoredPdfName(null);
    setSuccess(t('addComic.pdfRemoved'));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setPdfWarning('');
    setSubmitting(true);
    const { data, error: err, pdfError } = await createComic({ title, description, genres, coverFile, pdfFile });
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    setCreatedId(data);
    setSuccess(t('addComic.created'));
    if (pdfError) setPdfWarning(pdfError);
    setChapters([]);
    setChNumber('1');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdId) return;
    if (chPremium) {
      const price = Number(chPrice);
      if (!Number.isFinite(price) || price < 1) {
        setError(t('addComic.priceInvalid'));
        return;
      }
    }
    setError('');
    setSuccess('');
    setSubmitting(true);
    const { error: err } = await addChapter(createdId, {
      number: Number(chNumber),
      title: chTitle,
      isPremium: chPremium,
      priceCoins: chPremium ? Number(chPrice) : 0,
      pageFiles,
    });
    setSubmitting(false);
    if (err) {
      setError(err);
      return;
    }
    setSuccess(t('addComic.successChapter'));
    setChNumber(String(Number(chNumber) + 1));
    setChTitle('');
    setPageFiles([]);
    setChPremium(false);
    setChPrice('10');
    const { chapters: updated } = await getCreatorComic(createdId);
    setChapters(updated);
  };

  const inManageMode = Boolean(createdId);

  const handleEditComic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdId) return;
    setError('');
    setSuccess('');
    setEditSubmitting(true);
    const { error: err } = await updateComic(createdId, { title, description, genres, coverFile });
    setEditSubmitting(false);
    if (err) { setError(err); return; }
    setCoverFile(null);
    if (coverFile && coverPreview) {
      // refresh cover preview not needed; keep
    }
    const { data } = await getCreatorComic(createdId);
    if (data) { setCoverPreview(data.coverUrl); setTitle(data.title); setDescription(data.description ?? ''); setGenres(data.genres); }
    setSuccess(t('addComic.updated'));
  };

  const handleDeleteComic = async () => {
    if (!createdId) return;
    setError('');
    setSuccess('');
    setDeleting(true);
    const { error: err } = await deleteComic(createdId);
    setDeleting(false);
    if (err) { setError(err); return; }
    navigate('/profile');
  };

  if (loadingComic) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <Navbar />
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 py-12">
          <div className="h-10 bg-gray-300 rounded w-1/3 animate-pulse mb-8"></div>
          <div className="h-64 bg-gray-300 rounded-xl animate-pulse"></div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center">
        <div className="w-full flex items-center justify-between mb-6 gap-4">
          <h1 className="text-3xl font-bold font-heading text-ink">{t('addComic.title')}</h1>
          {inManageMode && (
            <Link
              to={`/comic/${createdId}`}
              className="px-4 py-2.5 min-h-11 border-2 border-primary text-ink rounded-lg text-sm font-bold hover:bg-primary hover:text-white transition-colors flex items-center gap-2"
            >
              <Eye size={16} aria-hidden="true" /> {t('addComic.viewComic')}
            </Link>
          )}
        </div>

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
        {pdfWarning && (
          <p role="status" className="w-full text-amber-700 text-sm mb-4 text-left bg-amber-500/15 border border-amber-500/30 rounded-lg px-4 py-3 font-medium">
            {t('addComic.pdfFailed')}
            {pdfWarning && <span className="block mt-1 text-xs opacity-80">{pdfWarning}</span>}
          </p>
        )}

        {/* ===================== Fase 1: Detail komik ===================== */}
        {!inManageMode ? (
          <form onSubmit={handleCreate} className="w-full flex flex-col gap-6 text-ink">
            {/* Cover upload */}
            <div className="flex flex-col sm:flex-row items-start gap-6">
              <label htmlFor="cover" className="w-40 h-56 rounded-xl overflow-hidden shadow-xl bg-surface cursor-pointer shrink-0 relative group border border-[var(--color-line)]">
                <img
                  src={coverPreview || 'https://placehold.co/400x600/EAE3D2/1F2544/png?text=Cover+Komik'}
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

            {/* Lampiran PDF (opsional) */}
            <div className="flex flex-col gap-2 text-left">
              <span className="font-bold text-base text-ink">{t('addComic.pdfSection')}</span>
              <p className="text-xs text-ink-muted">{t('addComic.pdfHint')}</p>
              <div className="flex items-center gap-3">
                <label
                  htmlFor="pdf"
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-11 border-2 border-primary text-ink rounded-lg text-sm font-bold hover:bg-primary hover:text-white transition-colors cursor-pointer"
                >
                  <Upload size={16} aria-hidden="true" /> {t('addComic.pdfLabel')}
                </label>
                <input
                  id="pdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfChange}
                  className="sr-only"
                />
                {pdfName && (
                  <span className="flex items-center gap-2 text-sm text-ink-muted truncate">
                    <FileDown size={16} aria-hidden="true" className="shrink-0" />
                    <span className="truncate">{pdfName}</span>
                    <button
                      type="button"
                      onClick={clearPdfSelection}
                      className="text-red-500 hover:underline shrink-0"
                      aria-label={t('addComic.pdfRemove')}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </span>
                )}
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <Button
                type="submit"
                disabled={submitting}
                size="lg"
                className="px-10"
              >
                {submitting ? t('common.loading') : t('addComic.createComic')}
              </Button>
            </div>
          </form>
        ) : (
          /* ===================== Fase 2: Tambah chapter ===================== */
          <div className="w-full flex flex-col gap-8">
            {/* Edit karya */}
            <form onSubmit={handleEditComic} className="w-full flex flex-col gap-5 text-ink text-left border border-[var(--color-line)] rounded-xl p-4 bg-surface/70">
              <h2 className="text-xl font-bold text-ink">{t('addComic.editSection')}</h2>
              <div className="flex flex-col sm:flex-row items-start gap-6">
                <label htmlFor="coverEdit" className="w-32 h-44 rounded-xl overflow-hidden shadow bg-surface cursor-pointer shrink-0 relative group border border-[var(--color-line)]">
                  <img
                    src={coverPreview || 'https://placehold.co/400x600/EAE3D2/1F2544/png?text=Cover'}
                    alt={t('addComic.cover')}
                    className="w-full h-full object-cover group-hover:brightness-75 transition-all"
                  />
                </label>
                <input id="coverEdit" type="file" accept="image/*" onChange={handleCoverChange} className="sr-only" />
                <div className="flex-1 w-full flex flex-col gap-4">
                  <Input
                    id="titleEdit"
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
                id="descEdit"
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
              <div className="flex justify-end">
                <Button type="submit" disabled={editSubmitting} size="sm">
                  {editSubmitting ? t('common.loading') : t('addComic.saveChanges')}
                </Button>
              </div>
            </form>

            {/* Danger zone */}
            <div className="w-full flex flex-col gap-3 border border-red-500/30 rounded-xl p-4 bg-red-500/5 text-left">
              <h3 className="font-bold text-ink text-red-600">{t('addComic.deleteComic')}</h3>
              <p className="text-xs text-ink-muted">{t('addComic.deleteHint')}</p>
              {!deleteConfirm ? (
                <div className="flex justify-end">
                  <Button type="button" variant="outline" size="sm" onClick={() => setDeleteConfirm(true)}>
                    {t('addComic.deleteComic')}
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-3 justify-end flex-wrap">
                  <span className="text-sm text-red-600 font-semibold">{t('addComic.deleteConfirm')}</span>
                  <Button type="button" variant="outline" size="sm" onClick={() => setDeleteConfirm(false)} disabled={deleting}>
                    {t('common.back')}
                  </Button>
                  <Button type="button" size="sm" onClick={handleDeleteComic} disabled={deleting}>
                    {deleting ? t('common.loading') : t('addComic.deleteConfirmBtn')}
                  </Button>
                </div>
              )}
            </div>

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

              {/* Chapter premium */}
              <div className="flex flex-col gap-3 border border-[var(--color-line)] rounded-lg p-4 bg-background/40">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chPremium}
                    onChange={(e) => setChPremium(e.target.checked)}
                    className="w-4 h-4 accent-primary"
                  />
                  <span className="font-bold text-sm text-ink">{t('addComic.premiumLabel')}</span>
                </label>
                <p className="text-xs text-ink-muted">{t('addComic.premiumHint')}</p>
                {chPremium && (
                  <Input
                    id="chPrice"
                    type="number"
                    min={1}
                    step={1}
                    label={t('addComic.priceLabel')}
                    value={chPrice}
                    onChange={(e) => setChPrice(e.target.value)}
                    containerClassName="sm:w-48"
                    className="bg-surface border border-[var(--color-line)]"
                    required
                  />
                )}
              </div>

              <div className="flex flex-col gap-2">
                <input
                  id="pages"
                  type="file"
                  accept="image/*"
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

            {/* Lampiran PDF karya (mode kelola) */}
            <div className="w-full flex flex-col gap-3 border border-[var(--color-line)] rounded-xl p-4 bg-surface/70 text-left">
              <h3 className="font-bold text-lg text-ink">{t('addComic.pdfSection')}</h3>
              <p className="text-xs text-ink-muted">{t('addComic.pdfHint')}</p>
              {storedPdfName ? (
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="flex items-center gap-2 text-sm text-ink-muted">
                    <FileDown size={16} aria-hidden="true" className="shrink-0" />
                    <span className="truncate max-w-[260px]">{storedPdfName}</span>
                  </span>
                  {storedPdfUrl && (
                    <a
                      href={storedPdfUrl + '?download'}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-bold text-ink hover:underline"
                    >
                      {t('detail.downloadPdf')}
                    </a>
                  )}
                </div>
              ) : (
                <p className="text-sm text-ink-muted">{t('addComic.pdfNone')}</p>
              )}
              <div className="flex items-center gap-3 flex-wrap">
                <label
                  htmlFor="pdfManage"
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-11 border-2 border-primary text-ink rounded-lg text-sm font-bold hover:bg-primary hover:text-white transition-colors cursor-pointer"
                >
                  <Upload size={16} aria-hidden="true" />
                  {storedPdfName ? t('addComic.pdfReplace') : t('addComic.pdfLabel')}
                </label>
                <input
                  id="pdfManage"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfChange}
                  className="sr-only"
                />
                {pdfName && (
                  <span className="flex items-center gap-2 text-sm text-ink-muted truncate">
                    <FileDown size={16} aria-hidden="true" className="shrink-0" />
                    <span className="truncate">{pdfName}</span>
                    <button
                      type="button"
                      onClick={clearPdfSelection}
                      className="text-red-500 hover:underline shrink-0"
                      aria-label={t('addComic.pdfRemove')}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </span>
                )}
                {pdfName && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={pdfBusy}
                    onClick={handleManagePdfUpload}
                  >
                    {pdfBusy ? t('common.loading') : t('addComic.pdfUploadBtn')}
                  </Button>
                )}
                {storedPdfName && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pdfBusy}
                    onClick={handleManagePdfRemove}
                  >
                    {pdfBusy ? t('common.loading') : t('addComic.pdfRemoveBtn')}
                  </Button>
                )}
              </div>
            </div>

            {/* Daftar chapter yang sudah ditambahkan */}
            <div className="w-full text-left">
              <h3 className="font-bold text-lg text-ink mb-3">{t('addComic.existingChapters')}</h3>
              {chapters.length === 0 ? (
                <p className="text-sm text-ink-muted">{t('addComic.noChapters')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {chapters.map((c) => (
                    <li key={c.id} className="flex items-center justify-between bg-surface border border-[var(--color-line)] rounded-lg px-4 py-3">
                      <span className="font-semibold text-ink">
                        {t('addComic.chapterWord')} {c.number}
                        {c.title ? ` — ${c.title}` : ''}
                        <span className="text-xs text-ink-muted ml-2">({c.pageCount} {t('addComic.pagesUnit')})</span>
                        {c.isPremium && (
                          <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 border border-amber-500/30">
                            {t('addComic.premiumBadge')} · {c.priceCoins}
                          </span>
                        )}
                      </span>
                      <Link
                        to={`/read/${createdId}/${c.number}`}
                        className="text-sm font-bold text-ink hover:underline flex items-center gap-1"
                      >
                        <Eye size={16} aria-hidden="true" /> {t('addComic.readChapter')}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="w-full flex justify-between items-center">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/profile')}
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
