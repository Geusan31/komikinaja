import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  AlertCircle,
  BookOpen,
  Moon,
  Sun,
  ZoomIn,
  ZoomOut,
  Lock,
  SlidersHorizontal,
  X,
  Clock,
} from 'lucide-react';
import { fetchMangaDetail } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme, type DarkIntensity, type ThemeMode } from '../context/ThemeContext';
import {
  isKitsuId,
  getCreatorComic,
  getChapterPages,
  type CreatorComic,
  type CreatorChapter,
} from '../services/creatorComics';
import { recordChapterView } from '../services/analytics';
import { recordChapterRead, updateChapterScrollProgress } from '../services/history';
import { isChapterUnlocked } from '../services/wallet';
import { Button } from '../components/Button';
import { UnlockModal } from '../components/UnlockModal';

const posKey = (comicId: string, ep: string) => `komikinaja_pos_${comicId}_${ep}`;

export const ReadingMode: React.FC = () => {
  const { id, episode } = useParams<{ id: string; episode: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { mode, darkIntensity, resolvedTheme, setMode, setDarkIntensity } = useTheme();
  const isCreator = id ? !isKitsuId(id) : false;
  const isDark = resolvedTheme === 'dark';

  // Data
  const [mangaTitle, setMangaTitle] = useState('');
  const [comic, setComic] = useState<CreatorComic | null>(null);
  const [chapters, setChapters] = useState<CreatorChapter[]>([]);
  const [chapterTitle, setChapterTitle] = useState('');
  const [pages, setPages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Status chapter premium & lock
  const [isLocked, setIsLocked] = useState(false);
  const [lockedChapter, setLockedChapter] = useState<CreatorChapter | null>(null);
  // Chapter premium yang mau dibuka lewat klik next/prev (modal di tempat).
  const [paywallChapter, setPaywallChapter] = useState<CreatorChapter | null>(null);
  // Penanda episode yang kontennya sudah siap (mencegah flash halaman lama).
  const [loadedEpisode, setLoadedEpisode] = useState<string | null>(null);
  // Status buka chapter premium untuk chapter prev/next (badge indikator).
  const [unlockedMap, setUnlockedMap] = useState<Record<string, boolean>>({});

  // Pengaturan baca, bottom sheet, & auto-hide saat scroll + tap-to-reveal (F08)
  const [zoom, setZoom] = useState(100);
  const [showSettings, setShowSettings] = useState(false);
  const [navVisible, setNavVisible] = useState(true);
  const restoredRef = React.useRef(false);
  const lastScrollYRef = React.useRef(0);

  // Muat konten sesuai sumber.
  useEffect(() => {
    if (!id || !episode) return;
    let cancelled = false;
    const cid = id;
    const ep = episode;

    const load = async (): Promise<boolean> => {
      // Reset pemulihan scroll untuk episode apa pun, termasuk saat user
      // memakai tombol back/forward browser (bukan hanya next/prev).
      restoredRef.current = false;
      if (isKitsuId(cid)) {
        const { data } = await fetchMangaDetail(cid);
        if (cancelled) return false;
        setMangaTitle(data?.title ?? '');
        setLoadedEpisode(ep);
        return true;
      }
      const chapterNumber = Number(ep);
      if (!Number.isFinite(chapterNumber)) return false;
      const { data, chapters: ch } = await getCreatorComic(cid);
      if (cancelled) return false;
      if (!data) return false;
      const current = ch.find((c) => c.number === chapterNumber);
      if (!current) return false;
      setComic(data);
      setChapters(ch);
      setChapterTitle(current.title ?? '');

      const isOwner = user?.id === data.authorId;
      if (current.isPremium && !isOwner) {
        const unlocked = await isChapterUnlocked(user?.id || '', current.id);
        if (!unlocked) {
          setIsLocked(true);
          setLockedChapter(current);
          setLoadedEpisode(ep);
          return true;
        }
      }

      setIsLocked(false);
      setLockedChapter(null);
      await recordChapterView(cid, current.id);
      await recordChapterRead({
        comicId: cid,
        title: data.title,
        cover: data.coverUrl,
        chapterId: current.id,
        chapterNumber: current.number,
        chapterTitle: current.title,
        totalChapters: ch.length,
        rating: data.rating ?? '4.9',
        views: data.views ?? '12.4K',
      });
      const { data: pageUrls, error } = await getChapterPages(current.id);
      if (cancelled) return false;
      if (error) return false;
      setPages(pageUrls);
      setLoadedEpisode(ep);
      return true;
    };

    load().then((ok) => {
      if (cancelled) return;
      if (!ok) {
        setLoadError(true);
        setLoadedEpisode(ep);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [id, episode, user?.id]);

  // Ingat posisi: pulihkan scroll saat konten siap (sekali saja).
  useEffect(() => {
    if (loading || loadError || !isCreator) return;
    if (restoredRef.current) return;
    if (!id || !episode) return;
    restoredRef.current = true;
    const saved = Number(window.localStorage.getItem(posKey(id, episode)) ?? '0');
    if (saved > 0) {
      requestAnimationFrame(() => window.scrollTo({ top: saved, behavior: 'auto' }));
    }
  }, [loading, loadError, isCreator, id, episode]);

  // Ingat posisi & perbarui persentase progres baca lokal saat scroll (F03).
  useEffect(() => {
    if (!isCreator || !id || !episode) return;
    const key = posKey(id, episode);
    const progressKey = `komikinaja_progress_${id}`;
    const chNum = Number(episode);
    let timeout: number | undefined;
    const computeScrollPct = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return 100;
      return Math.round((window.scrollY / scrollable) * 100);
    };
    const persistProgress = () => {
      window.localStorage.setItem(key, String(window.scrollY));
      if (Number.isFinite(chNum)) {
        const scrollPct = computeScrollPct();
        updateChapterScrollProgress(id, chNum, scrollPct, chapters.length || null);
        if (chapters.length > 0) {
          const idx = chapters.findIndex((c) => c.number === chNum);
          if (idx >= 0) {
            const pct = Math.round(((idx + Math.min(1, Math.max(0, scrollPct / 100))) / chapters.length) * 100);
            const prev = Number(window.localStorage.getItem(progressKey) ?? '0');
            if (!Number.isFinite(prev) || pct > prev) {
              window.localStorage.setItem(progressKey, String(pct));
            }
          }
        }
      }
    };
    const save = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(persistProgress, 200);
    };
    const saveNow = () => persistProgress();
    window.addEventListener('scroll', save, { passive: true });
    window.addEventListener('beforeunload', saveNow);
    return () => {
      window.removeEventListener('scroll', save);
      window.removeEventListener('beforeunload', saveNow);
      saveNow();
    };
  }, [isCreator, id, episode, chapters]);

  // Auto-hide navigasi melayang saat scroll turun; tampil kembali di ujung bawah atau saat tap kanvas (F08)
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    const onScroll = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;
      const nearBottom =
        window.innerHeight + currentY >= document.documentElement.scrollHeight - 160;

      if (nearBottom || currentY < 48) {
        setNavVisible(true);
      } else if (delta > 12) {
        setNavVisible(false);
      }
      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Tutup bottom sheet dengan tombol Escape
  useEffect(() => {
    if (!showSettings) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowSettings(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSettings]);

  const controlsHidden = !navVisible && !showSettings;

  const currentNumber = Number(episode);
  const chapterIndex = chapters.findIndex((c) => c.number === currentNumber);
  const prevChapter = chapterIndex > 0 ? chapters[chapterIndex - 1] : null;
  const nextChapter =
    chapterIndex >= 0 && chapterIndex < chapters.length - 1 ? chapters[chapterIndex + 1] : null;

  const isOwner = !!user && !!comic && user.id === comic.authorId;
  const isLockedTarget = (chapter: CreatorChapter | null) =>
    !!chapter && chapter.isPremium && !isOwner && !unlockedMap[chapter.id];

  // Cek status buka chapter premium tujuan (prev/next) untuk badge indikator.
  useEffect(() => {
    if (!user || !comic) return;
    let cancelled = false;
    const targets = [prevChapter, nextChapter].filter(
      (c): c is CreatorChapter => !!c && c.isPremium,
    );
    targets.forEach((c) => {
      isChapterUnlocked(user.id, c.id).then((ok) => {
        if (!cancelled) setUnlockedMap((prev) => ({ ...prev, [c.id]: ok }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [user, comic, prevChapter, nextChapter]);

  const displayTitle = isCreator ? (comic?.title ?? '') : mangaTitle;
  const chapterLabel = chapterTitle
    ? `${t('read.chapterLabel')} ${episode} — ${chapterTitle}`
    : `${t('read.chapterLabel')} ${episode}`;

  /**
   * Kembali keluar dari mode baca. Kalau pembaca masuk dari halaman lain
   * (detail/Home), kembali ke halaman itu. Kalau link dibuka langsung,
   * fallback ke detail komik agar tidak keluar dari aplikasi.
   */
  const handleBack = () => {
    const historyIdx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (historyIdx > 0) {
      navigate(-1);
    } else {
      navigate(`/comic/${id}`, { replace: true });
    }
  };

  const handleGoToChapter = async (chapterNum: number) => {
    const target = chapters.find((c) => c.number === chapterNum) ?? null;

    // Jangan biarkan pembaca masuk chapter premium yang belum dibeli:
    // tampilkan modal pembayaran di tempat, baru pindah setelah sukses.
    if (target && target.isPremium && !isOwner) {
      // Hanya percaya cache kalau statusnya sudah terbuka. Kalau false/belum
      // diketahui, cek ulang ke DB agar tidak menagih dua kali.
      const unlocked =
        unlockedMap[target.id] === true
          ? true
          : await isChapterUnlocked(user?.id || '', target.id);
      if (!unlocked) {
        setPaywallChapter(target);
        return;
      }
    }

    setLoading(true);
    setPages([]);
    restoredRef.current = false;
    // replace: pindah chapter tidak menumpuk history, sehingga tombol back
    // tetap keluar dari reader (ke detail/Home), bukan ke chapter sebelumnya.
    navigate(`/read/${id}/${chapterNum}`, { replace: true });
  };

  const handleUnlockedChapter = async () => {
    if (!comic || !lockedChapter) return;
    const chapter = lockedChapter;
    setLoading(true);
    setPages([]);
    setLoadError(false);
    setIsLocked(false);
    setLockedChapter(null);
    setUnlockedMap((prev) => ({ ...prev, [chapter.id]: true }));
    setChapterTitle(chapter.title ?? '');
    restoredRef.current = false;
    await recordChapterView(comic.id, chapter.id);
    await recordChapterRead({
      comicId: comic.id,
      title: comic.title,
      cover: comic.coverUrl,
      chapterId: chapter.id,
      chapterNumber: chapter.number,
      chapterTitle: chapter.title,
      totalChapters: chapters.length,
      rating: comic.rating ?? '4.9',
      views: comic.views ?? '12.4K',
    });
    const { data: pageUrls, error } = await getChapterPages(chapter.id);
    if (error) {
      setLoadError(true);
      setLoading(false);
      return;
    }
    setPages(pageUrls);
    setLoadedEpisode(episode ?? null);
    setLoading(false);
  };

  const zoomOut = () => setZoom((z) => Math.max(50, z - 25));
  const zoomIn = () => setZoom((z) => Math.min(200, z + 25));

  const pageBackgroundClass = isDark
    ? darkIntensity === 'amoled'
      ? 'bg-black'
      : 'bg-[#141B2D]'
    : 'bg-background';

  const floatingBtnActiveClass = isDark
    ? 'bg-[#1C253D]/95 text-[#F3F0EA] border-white/30 hover:bg-[#273352] cursor-pointer'
    : 'bg-[#1F2544]/95 text-white border-white/30 hover:bg-[#161A30] cursor-pointer';

  const floatingBtnDisabledClass = isDark
    ? 'bg-[#1C253D]/45 text-[#F3F0EA]/45 border-white/15 cursor-not-allowed'
    : 'bg-[#1F2544]/40 text-white/60 border-white/20 cursor-not-allowed';

  return (
    <div className={`min-h-screen flex flex-col relative ${pageBackgroundClass}`}>
      {/* Topbar — selaras dengan tinggi & tipografi Navbar */}
      <header className="sticky top-0 w-full bg-[var(--color-nav)] px-4 md:px-8 py-3.5 min-h-14 flex items-center justify-between gap-2 z-50 border-b border-white/10 shadow-sm">
        <button
          type="button"
          onClick={handleBack}
          aria-label={t('common.back')}
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-[#F4EFE6] hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
        >
          <ChevronLeft size={24} />
        </button>

        <div className="flex flex-col items-center min-w-0 text-white">
          <span className="text-sm font-bold font-heading truncate max-w-44 sm:max-w-md">
            {loading ? t('common.loading') : displayTitle || t('detail.notFound')}
          </span>
          {isCreator && !loading && (
            <span className="text-xs text-gray-300 truncate max-w-44 sm:max-w-md">
              {chapterLabel}
            </span>
          )}
          {!user && (
            <p className="mt-1 text-xs text-ink-muted">
              {t('read.historyNudge')}
            </p>
          )}
        </div>

        {/* Kontrol baca & tombol buka Bottom Sheet Pengaturan */}
        <div className="flex items-center gap-1.5 shrink-0 text-[#F4EFE6]">
          {isCreator && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={zoomOut}
                aria-label={t('read.zoomOut')}
                title={t('read.zoomOut')}
                className="min-w-10 min-h-10 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ZoomOut size={18} />
              </button>
              <span className="text-xs font-bold w-10 text-center text-white">{zoom}%</span>
              <button
                type="button"
                onClick={zoomIn}
                aria-label={t('read.zoomIn')}
                title={t('read.zoomIn')}
                className="min-w-10 min-h-10 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <ZoomIn size={18} />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label={t('read.settings')}
            aria-expanded={showSettings}
            title={t('read.settings')}
            className="min-w-11 min-h-11 px-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 transition-colors cursor-pointer text-xs font-semibold"
          >
            {isDark ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
            <SlidersHorizontal size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Konten */}
      {loading || loadedEpisode !== episode ? (
        <main className="flex-1 w-full flex flex-col items-center justify-center p-6 gap-3">
          <div className="w-72 h-96 bg-surface rounded-xl animate-pulse" />
          <p className="text-sm text-ink-muted">{t('common.loading')}</p>
        </main>
      ) : isLocked && lockedChapter ? (
        /* Chapter premium terkunci — info ringkas + modal konfirmasi pembelian */
        <main className="flex-1 w-full flex flex-col items-center justify-center p-6 gap-4">
          <div className="max-w-md w-full bg-surface border border-[var(--color-line)] rounded-xl p-8 flex flex-col items-center gap-3 text-center shadow-lg">
            <div className="w-14 h-14 rounded-xl bg-ink/10 flex items-center justify-center text-ink border border-[var(--color-line)]">
              <Lock size={26} aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold font-heading text-ink">{t('read.lockedTitle')}</h1>
            <p className="text-sm text-ink-muted">
              {comic?.title} — {t('read.chapterLabel')} {lockedChapter.number}
            </p>
            <p className="text-xs text-ink-muted max-w-xs">{t('read.lockedHint')}</p>
          </div>
          <UnlockModal
            chapter={lockedChapter}
            comicId={comic?.id ?? id ?? ''}
            comicTitle={comic?.title ?? ''}
            creatorId={comic?.authorId}
            onClose={handleBack}
            onUnlocked={handleUnlockedChapter}
          />
        </main>
      ) : loadError ? (
        <main className="flex-1 w-full flex flex-col items-center justify-center p-6">
          <div className="max-w-xl w-full bg-surface rounded-xl border border-[var(--color-line)] p-8 flex flex-col items-center gap-4 text-center">
            <div className="w-14 h-14 rounded-xl bg-red-500/15 flex items-center justify-center">
              <AlertCircle size={28} className="text-red-500" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold font-heading text-ink">{t('detail.notFound')}</h1>
            <Button onClick={() => navigate(`/comic/${id}`)}>{t('read.backToDetail')}</Button>
          </div>
        </main>
      ) : !isCreator ? (
        /* Katalog Kitsu — tidak menyediakan halaman komik (jujur) */
        <main className="flex-1 w-full flex flex-col items-center justify-center p-6">
          <div className="max-w-xl w-full bg-[var(--color-nav)] rounded-xl border border-white/15 p-8 flex flex-col items-center gap-4 text-center shadow-lg">
            <div className="w-14 h-14 rounded-xl bg-white/10 flex items-center justify-center">
              <BookOpen size={28} className="text-white" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold font-heading text-white">{t('read.notAvailableTitle')}</h1>
            <p className="text-gray-300 text-sm leading-relaxed">{t('read.notAvailableDesc')}</p>
            <button
              type="button"
              onClick={() => navigate(`/comic/${id}`)}
              className="mt-2 min-h-11 px-6 py-2.5 bg-[#F4EFE6] text-[#1F2544] font-semibold rounded-lg hover:bg-white transition-colors flex items-center gap-2 cursor-pointer text-sm"
            >
              <AlertCircle size={16} aria-hidden="true" />
              {t('read.backToDetail')}
            </button>
          </div>
        </main>
      ) : (
        /* Karya creator — kanvas panel netral (F04) + tap-to-reveal (F08) + Curved Ergonomic Buttons (F06/F07) */
        <main className="flex-1 w-full pb-28">
          {pages.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-10 gap-3 text-center">
              <BookOpen size={28} className="text-ink" aria-hidden="true" />
              <h2 className="text-lg font-bold font-heading text-ink">{t('read.noPages')}</h2>
              <p className="text-sm text-ink-muted">{t('read.noPagesDesc')}</p>
            </div>
          ) : (
            <div
              onClick={() => setNavVisible((v) => !v)}
              role="region"
              aria-label={t('read.tapRevealHint')}
              className="w-full overflow-x-auto bg-neutral-100 dark:bg-neutral-950/60 py-2 cursor-pointer"
            >
              {/* Kanvas panel komik selalu netral agar warna ilustrasi tidak berubah */}
              <div
                style={{ width: `${zoom}%` }}
                className="mx-auto max-w-3xl flex flex-col bg-white shadow-sm"
              >
                {pages.map((url, i) => (
                  <img
                    key={`${url}-${i}`}
                    src={url}
                    alt={`${t('read.chapterLabel')} ${episode} — ${i + 1}`}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    draggable={false}
                    onError={(e) => {
                      const img = e.currentTarget as HTMLImageElement;
                      console.warn('[reader] Gagal memuat halaman:', url);
                      img.onerror = null;
                      img.src = 'https://placehold.co/800x1200/EAE3D2/1F2544/png?text=Gambar+tidak+dimuat';
                      img.alt = t('read.imageError');
                    }}
                    className="w-full h-auto select-none block"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Counter chapter (nav prev/next via tombol Curved Ergonomic Thumb-Zone) */}
          <div className="w-full max-w-3xl mx-auto px-4 py-8 flex justify-center">
            <span className="text-sm font-semibold text-ink-muted">
              {chapterIndex >= 0 ? `${chapterIndex + 1} / ${chapters.length}` : ''}
            </span>
          </div>

          {/* Curved Ergonomic Thumb-Zone Floating Buttons (F06: >=52x52px, F07: subtle border 1px, < Prev / Next >, disabled state, F08: auto-hide & tap-to-reveal) */}
          <button
            type="button"
            disabled={!prevChapter}
            aria-disabled={!prevChapter}
            onClick={() => {
              if (prevChapter) void handleGoToChapter(prevChapter.number);
            }}
            onFocus={() => setNavVisible(true)}
            title={
              prevChapter
                ? `${t('read.prevChapter')} (Ch. ${prevChapter.number})`
                : t('read.firstChapter')
            }
            aria-label={
              prevChapter
                ? `${t('read.prevChapter')} (Ch. ${prevChapter.number})`
                : t('read.firstChapter')
            }
            className={`fixed left-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 min-w-[56px] min-h-[56px] px-4 py-2.5 rounded-r-full rounded-l-2xl border backdrop-blur-md shadow-xl flex flex-col items-start justify-center transition-all duration-300 ${
              prevChapter ? floatingBtnActiveClass : floatingBtnDisabledClass
            } ${controlsHidden ? 'translate-y-24 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'}`}
          >
            <span className="text-xs font-extrabold tracking-wide leading-tight">
              {t('read.prevShort')}
            </span>
            <span className="text-[10px] opacity-80 leading-tight">
              {prevChapter ? `Ch. ${prevChapter.number}` : t('read.firstChapter')}
            </span>
            {isLockedTarget(prevChapter) && (
              <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-100 border border-amber-300/40 flex items-center gap-0.5">
                <Lock size={8} aria-hidden="true" /> {t('detail.premiumChapter')}
              </span>
            )}
          </button>

          <button
            type="button"
            disabled={!nextChapter}
            aria-disabled={!nextChapter}
            onClick={() => {
              if (nextChapter) void handleGoToChapter(nextChapter.number);
            }}
            onFocus={() => setNavVisible(true)}
            title={
              nextChapter
                ? `${t('read.nextChapter')} (Ch. ${nextChapter.number})`
                : t('read.lastChapter')
            }
            aria-label={
              nextChapter
                ? `${t('read.nextChapter')} (Ch. ${nextChapter.number})`
                : t('read.lastChapter')
            }
            className={`fixed right-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 min-w-[56px] min-h-[56px] px-4 py-2.5 rounded-l-full rounded-r-2xl border backdrop-blur-md shadow-xl flex flex-col items-end justify-center transition-all duration-300 ${
              nextChapter ? floatingBtnActiveClass : floatingBtnDisabledClass
            } ${controlsHidden ? 'translate-y-24 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'}`}
          >
            <span className="text-xs font-extrabold tracking-wide leading-tight">
              {t('read.nextShort')}
            </span>
            <span className="text-[10px] opacity-80 leading-tight">
              {nextChapter ? `Ch. ${nextChapter.number}` : t('read.lastChapter')}
            </span>
            {isLockedTarget(nextChapter) && (
              <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-100 border border-amber-300/40 flex items-center gap-0.5">
                <Lock size={8} aria-hidden="true" /> {t('detail.premiumChapter')}
              </span>
            )}
          </button>
        </main>
      )}

      {/* Bottom Sheet Kustomisasi Mode Baca (Auto Dark Mode, Dark Gray vs AMOLED Black, Zoom) */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setShowSettings(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('read.settings')}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-t-3xl bg-surface border-t border-x border-[var(--color-line)] p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl flex flex-col gap-5 text-left"
          >
            <div className="w-12 h-1.5 rounded-full bg-ink/25 mx-auto -mt-2" aria-hidden="true" />

            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-lg text-ink flex items-center gap-2">
                <SlidersHorizontal size={18} aria-hidden="true" />
                {t('read.settings')}
              </h2>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                aria-label={t('read.closeSettings')}
                className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-ink/10 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Pilihan Mode Tema */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t('read.themeSection')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: 'auto', label: t('theme.auto'), icon: Clock },
                    { key: 'light', label: t('theme.light'), icon: Sun },
                    { key: 'dark', label: t('theme.dark'), icon: Moon },
                  ] as { key: ThemeMode; label: string; icon: React.ComponentType<{ size?: number }> }[]
                ).map(({ key, label, icon: Icon }) => {
                  const active = mode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMode(key)}
                      aria-pressed={active}
                      className={`min-h-12 px-3 py-2.5 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-background text-ink border-[var(--color-line)] hover:border-ink/40'
                      }`}
                    >
                      <Icon size={16} />
                      <span className="truncate max-w-full">{label}</span>
                    </button>
                  );
                })}
              </div>
              {mode === 'auto' && (
                <p className="text-xs text-ink-muted">{t('theme.autoDesc')}</p>
              )}
            </div>

            {/* Pilihan Intensitas Gelap: Dark Gray vs AMOLED Black */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {t('read.surfaceSection')}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'gray', label: t('theme.darkGray'), swatch: 'bg-[#141B2D]' },
                    { key: 'amoled', label: t('theme.amoled'), swatch: 'bg-black' },
                  ] as { key: DarkIntensity; label: string; swatch: string }[]
                ).map((item) => {
                  const active = darkIntensity === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setDarkIntensity(item.key)}
                      aria-pressed={active}
                      className={`min-h-12 px-4 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-background text-ink border-[var(--color-line)] hover:border-ink/40'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full border border-white/40 shrink-0 ${item.swatch}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Zoom Halaman (untuk karya kreator) */}
            {isCreator && (
              <div className="flex items-center justify-between pt-2 border-t border-[var(--color-line)]">
                <span className="text-sm font-bold text-ink">{t('read.zoomLabel')}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={zoomOut} aria-label={t('read.zoomOut')}>
                    <ZoomOut size={16} />
                  </Button>
                  <span className="text-sm font-bold text-ink w-12 text-center">{zoom}%</span>
                  <Button variant="outline" size="sm" onClick={zoomIn} aria-label={t('read.zoomIn')}>
                    <ZoomIn size={16} />
                  </Button>
                </div>
              </div>
            )}

            <p className="text-xs text-ink-muted bg-background/70 rounded-lg px-3 py-2 border border-[var(--color-line)]">
              {t('read.dimHint')}
            </p>
          </div>
        </div>
      )}

      {/* Modal pembayaran saat next/prev menuju chapter premium terkunci */}
      {paywallChapter && (
        <UnlockModal
          chapter={paywallChapter}
          comicId={comic?.id ?? id ?? ''}
          comicTitle={comic?.title ?? ''}
          creatorId={comic?.authorId}
          onClose={() => setPaywallChapter(null)}
          onUnlocked={() => {
            if (!paywallChapter) return;
            const target = paywallChapter;
            setPaywallChapter(null);
            setUnlockedMap((prev) => ({ ...prev, [target.id]: true }));
            setLoading(true);
            setPages([]);
            restoredRef.current = false;
            navigate(`/read/${id}/${target.number}`, { replace: true });
          }}
        />
      )}
    </div>
  );
};
