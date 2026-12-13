import React, { useEffect, useMemo, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ComicCard, ComicSkeleton } from '../components/ComicCard';
import { Button } from '../components/Button';
import { heroBanners } from '../data/dummy';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  BookOpen,
  Play,
  Star,
  Eye,
  Sparkles,
  Flame,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchManga, fetchTopManga } from '../services/api';
import { getPersonalizedRecommendations } from '../services/recommend';
import { listHistory, type HistoryEntry } from '../services/history';
import { listPublishedComics, type CreatorComic } from '../services/creatorComics';
import { useLanguage } from '../context/LanguageContext';
import type { Comic } from '../types/comic';

interface SectionState {
  mangas: Comic[];
  loading: boolean;
  error: boolean;
}

interface HeroSlide {
  id: string;
  title: string;
  description: string;
  cover: string;
  url: string;
  ctaLabel: string;
  isContinue: boolean;
  badgeKind?: 'continue' | 'creator' | 'trending';
  chapterLabel?: string;
  rating?: string;
  views?: string;
  progressPercent?: number;
  detailUrl?: string;
}

const emptySection: SectionState = { mangas: [], loading: true, error: false };

export const Home: React.FC = () => {
  const { t } = useLanguage();
  const [rekomendasi, setRekomendasi] = useState<SectionState>(emptySection);
  const [terakhirUpdate, setTerakhirUpdate] = useState<SectionState>(emptySection);
  const [shounen, setShounen] = useState<SectionState>(emptySection);
  const [fantasi, setFantasi] = useState<SectionState>(emptySection);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentBanner, setCurrentBanner] = useState(0);
  const [topBanners, setTopBanners] = useState<HeroSlide[]>(() =>
    heroBanners.map((b) => ({
      id: `fallback-${b.id}`,
      title: b.title,
      description: b.description,
      cover: b.cover,
      url: b.url,
      ctaLabel: '',
      isContinue: false,
      badgeKind: 'trending' as const,
      rating: '4.8',
      views: '24.5K',
    })),
  );
  const [reloadKey, setReloadKey] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [creatorWorks, setCreatorWorks] = useState<CreatorComic[]>([]);
  const navigate = useNavigate();

  // Gabungkan Dynamic Hero Banner (F01) jika ada riwayat, atau Adaptive Fallback State (F02: Karya Kreator Baru Pilihan & Trending)
  const heroSlides = useMemo<HeroSlide[]>(() => {
    const fallbackCta = t('home.heroBtn');
    const creatorSlides: HeroSlide[] = creatorWorks.slice(0, 2).map((c) => ({
      id: `creator-${c.id}`,
      title: c.title,
      description:
        c.description || 'Karya kreator pilihan terbaru yang siap kamu baca di KomikinAja.',
      cover: c.coverUrl || '/assets/Poster_1.jpeg',
      url: (c.chapterCount ?? 0) > 0 ? `/read/${c.id}/1` : `/comic/${c.id}`,
      ctaLabel: (c.chapterCount ?? 0) > 0 ? t('home.startReading') : fallbackCta,
      isContinue: false,
      badgeKind: 'creator',
      chapterLabel: c.chapterCount ? `${c.chapterCount} Ch.` : 'Baru',
      rating: c.rating || '4.9',
      views: c.views || '12.4K',
      detailUrl: `/comic/${c.id}`,
    }));

    const trendingSlides = topBanners.map((b) => ({
      ...b,
      badgeKind: 'trending' as const,
      ctaLabel: b.ctaLabel || fallbackCta,
    }));

    const fallbackPool = [...creatorSlides, ...trendingSlides];

    if (history.length === 0) return fallbackPool;

    const latest = history[0];
    const hasChapter = latest.lastChapterNumber !== null;
    let storedProgress: number | undefined;
    try {
      const raw = window.localStorage.getItem(`komikinaja_progress_${latest.comicId}`);
      if (raw) {
        const n = Number(raw);
        if (Number.isFinite(n) && n > 0) storedProgress = Math.min(100, Math.round(n));
      }
    } catch {
      // ignore
    }
    const progressPercent =
      typeof latest.progressPercent === 'number'
        ? Math.max(5, Math.min(100, Math.round(latest.progressPercent)))
        : storedProgress !== undefined
          ? storedProgress
          : hasChapter
            ? 35
            : 15;
    const chapterBadge = hasChapter
      ? latest.totalChapters
        ? `Ch. ${latest.lastChapterNumber} / ${latest.totalChapters}`
        : `Ch. ${latest.lastChapterNumber}`
      : t('home.continueBadge');
    const continueSlide: HeroSlide = {
      id: `continue-${latest.comicId}`,
      title: latest.title,
      description: hasChapter
        ? latest.lastChapterTitle
          ? t('home.resumeComicDescNamed', {
              chapter: latest.lastChapterNumber as number,
              title: latest.lastChapterTitle,
            })
          : t('home.resumeComicDesc', { chapter: latest.lastChapterNumber as number })
        : t('home.resumeViewDesc'),
      cover: latest.cover || fallbackPool[0]?.cover || '/assets/Poster_1.jpeg',
      url: hasChapter ? `/read/${latest.comicId}/${latest.lastChapterNumber}` : `/comic/${latest.comicId}`,
      ctaLabel: hasChapter
        ? t('home.resumeChapter', { chapter: latest.lastChapterNumber as number })
        : t('home.continueReading'),
      isContinue: true,
      badgeKind: 'continue',
      chapterLabel: chapterBadge,
      rating: latest.rating || '4.9',
      views: latest.views || '18.4K',
      progressPercent,
      detailUrl: hasChapter ? `/comic/${latest.comicId}` : undefined,
    };

    return [continueSlide, ...fallbackPool];
  }, [history, creatorWorks, topBanners, t]);

  const activeBannerIdx = currentBanner < heroSlides.length ? currentBanner : 0;
  const activeSlide = heroSlides[activeBannerIdx];
  const hasContinueBanner = history.length > 0;

  // Auto-slide banner — berhenti di slide 0 jika Continue Reading aktif agar tidak berpindah saat user mau klik (< 5 dtk)
  useEffect(() => {
    if (hasContinueBanner && activeBannerIdx === 0) return;
    const timer = window.setInterval(() => {
      setCurrentBanner((c) => (c >= heroSlides.length - 1 ? 0 : c + 1));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasContinueBanner, activeBannerIdx, heroSlides.length]);

  const nextBanner = () => {
    setCurrentBanner((prev) => (prev >= heroSlides.length - 1 ? 0 : prev + 1));
  };

  const prevBanner = () => {
    setCurrentBanner((prev) => (prev <= 0 ? heroSlides.length - 1 : prev - 1));
  };

  // Muat semua data paralel — tidak perlu berurutan.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getPersonalizedRecommendations(6),
      fetchTopManga(6),
      fetchManga(1, '', 6),
      fetchManga(1, 'shounen', 6),
      fetchManga(1, 'fantasy', 6),
    ]).then(([rec, bannerTop, update, shounenData, fantasiData]) => {
      if (cancelled) return;

      setRekomendasi({ mangas: rec.data, loading: false, error: rec.error });

      if (bannerTop.data.length >= 3) {
        const dynamicBanners: HeroSlide[] = bannerTop.data.slice(0, 3).map((manga, idx) => ({
          id: `top-${manga.mal_id}`,
          title: manga.title,
          description: manga.synopsis || 'Komik populer yang wajib kamu baca di KomikinAja!',
          cover:
            manga.images?.webp?.large_image_url ||
            manga.images?.webp?.image_url ||
            manga.images?.jpg?.image_url ||
            heroBanners[idx]?.cover,
          url: `/comic/${manga.mal_id}`,
          ctaLabel: '',
          isContinue: false,
          badgeKind: 'trending',
          chapterLabel: manga.chapters ? `${manga.chapters} Ch.` : 'Ongoing',
          rating: manga.score ? manga.score.toFixed(1) : '4.7',
          views: manga.members ? `${(manga.members / 1000).toFixed(1)}K` : '15.2K',
        }));
        setTopBanners(dynamicBanners);
      }

      setTerakhirUpdate({ mangas: update.data, loading: false, error: update.error });
      setShounen({ mangas: shounenData.data, loading: false, error: shounenData.error });
      setFantasi({ mangas: fantasiData.data, loading: false, error: fantasiData.error });
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleRetry = () => {
    setRekomendasi(emptySection);
    setTerakhirUpdate(emptySection);
    setShounen(emptySection);
    setFantasi(emptySection);
    setReloadKey((k) => k + 1);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/category?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  // Ambil riwayat baca untuk Dynamic Hero Banner & section "Lanjutkan membaca" (mendukung Guest via localStorage — F03).
  useEffect(() => {
    let cancelled = false;
    listHistory(6).then(({ data }) => {
      if (cancelled) return;
      setHistory(data);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Muat karya creator agar berdampingan dengan katalog Kitsu (M4).
  useEffect(() => {
    let cancelled = false;
    listPublishedComics(6).then(({ data }) => {
      if (cancelled) return;
      setCreatorWorks(data);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8 flex flex-col gap-10 md:gap-12">
        {/* Dynamic Hero Banner — Prioritas Continue Reading saat ada riwayat */}
        <section
          aria-label={activeSlide?.isContinue ? t('home.continueBadge') : t('nav.recommendation')}
          className="relative w-full rounded-3xl overflow-hidden bg-[var(--color-nav)] text-white p-6 md:p-12 flex flex-col md:flex-row items-center justify-between gap-6 md:gap-8 min-h-[300px] md:min-h-[400px] border border-white/10 shadow-md"
        >
          <div
            className="w-full md:w-1/2 flex flex-col items-start text-left z-10"
            key={`text-${activeSlide?.id}`}
          >
            {/* Status Badge: Continue Reading (F01) atau Adaptive Fallback State (F02) */}
            {activeSlide?.badgeKind === 'continue' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-300/20 text-amber-200 border border-amber-300/35 text-xs font-bold mb-3">
                <BookOpen size={14} aria-hidden="true" />
                {t('home.continueBadge')}
              </span>
            ) : activeSlide?.badgeKind === 'creator' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-300/20 text-emerald-200 border border-emerald-300/35 text-xs font-bold mb-3">
                <Sparkles size={14} aria-hidden="true" />
                {t('home.fallbackCreatorBadge')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-300/20 text-sky-200 border border-sky-300/35 text-xs font-bold mb-3">
                <Flame size={14} aria-hidden="true" />
                {t('home.fallbackTrendingBadge')}
              </span>
            )}

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold font-heading mb-2.5 leading-tight drop-shadow-md text-white line-clamp-2">
              {activeSlide?.title}
            </h1>
            {/* Metadata Pills: Chapter, Rating, Views (F01 & F02) */}
            <div className="flex flex-wrap items-center gap-2 mb-3 text-xs font-semibold text-gray-100">
              {activeSlide?.chapterLabel && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 border border-white/20">
                  <BookOpen size={12} aria-hidden="true" />
                  {activeSlide.chapterLabel}
                </span>
              )}
              {activeSlide?.rating && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 border border-white/20">
                  <Star size={12} className="text-amber-300 fill-amber-300" aria-hidden="true" />
                  {activeSlide.rating}
                </span>
              )}
              {activeSlide?.views && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 border border-white/20">
                  <Eye size={12} aria-hidden="true" />
                  {activeSlide.views}
                </span>
              )}
            </div>

            <p className="text-gray-200 text-sm md:text-base mb-5 max-w-md line-clamp-2 md:line-clamp-3 drop-shadow">
              {activeSlide?.description}
            </p>

            {/* Progress Bar 6 px khusus Dynamic Hero Banner / Continue Reading (F01) */}
            {activeSlide?.isContinue && typeof activeSlide.progressPercent === 'number' && (
              <div className="w-full max-w-md mb-5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-200">
                  <span>{t('home.progressLabel')}</span>
                  <span className="text-amber-200">{activeSlide.progressPercent}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={t('home.progressLabel')}
                  aria-valuenow={activeSlide.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-[6px] rounded-full bg-white/20 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-amber-300 transition-all duration-300"
                    style={{ width: `${activeSlide.progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={activeSlide?.url || '#'}
                className="inline-flex items-center justify-center gap-2 min-h-12 bg-[#F4EFE6] text-[#1F2544] px-6 py-3 rounded-lg font-bold hover:bg-white transition-colors shadow-sm text-sm md:text-base"
              >
                {(activeSlide?.isContinue || activeSlide?.badgeKind === 'creator') && (
                  <Play size={16} className="fill-current" aria-hidden="true" />
                )}
                {activeSlide?.ctaLabel}
              </Link>
              {activeSlide?.detailUrl && (
                <Link
                  to={activeSlide.detailUrl}
                  className="inline-flex items-center justify-center min-h-12 px-4 py-3 rounded-lg font-semibold text-sm text-[#F4EFE6] border border-white/30 hover:bg-white/10 transition-colors"
                >
                  {t('home.viewDetail')}
                </Link>
              )}
            </div>
          </div>

          {/* Hero Carousel Display */}
          <div className="w-full md:w-1/2 flex items-center justify-center gap-3 md:gap-4 z-10 pb-4 md:pb-0">
            <button
              type="button"
              onClick={prevBanner}
              aria-label="Banner sebelumnya"
              className="p-2.5 min-w-11 min-h-11 flex items-center justify-center hover:bg-white/20 rounded-full transition-colors bg-black/25 backdrop-blur-sm text-white cursor-pointer"
            >
              <ChevronLeft size={22} />
            </button>
            <Link
              to={activeSlide?.url || '#'}
              className="relative w-40 h-56 sm:w-52 sm:h-76 md:w-60 md:h-88 rounded-xl overflow-hidden shadow-2xl shrink-0 border border-white/15"
              key={`img-${activeSlide?.id}`}
            >
              <img
                src={activeSlide?.cover}
                alt={activeSlide?.title || 'Hero Cover'}
                className="w-full h-full object-cover"
              />
            </Link>
            <button
              type="button"
              onClick={nextBanner}
              aria-label="Banner berikutnya"
              className="p-2.5 min-w-11 min-h-11 flex items-center justify-center hover:bg-white/20 rounded-full transition-colors bg-black/25 backdrop-blur-sm text-white cursor-pointer"
            >
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Dots Indicator */}
          <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex gap-2 z-10">
            {heroSlides.map((slide, idx) => (
              <button
                type="button"
                key={slide.id}
                onClick={() => setCurrentBanner(idx)}
                aria-label={`Ke banner ${idx + 1}`}
                aria-current={activeBannerIdx === idx}
                className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                  activeBannerIdx === idx ? 'bg-white scale-125' : 'bg-white/40 hover:bg-white/60'
                }`}
              />
            ))}
          </div>

          {/* Semi-transparent MC / Comic Artwork Backdrop (samar namun tetap tajam & hidup, bukan abu polos) */}
          {activeSlide?.cover && (
            <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
              <img
                src={activeSlide.cover}
                alt=""
                className="w-full h-full object-cover object-top opacity-40 scale-105 saturate-125 transition-all duration-700 ease-out"
              />
              {/* Scrim gradasi sinematik agar teks & progress bar tetap kontras tinggi WCAG AA */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#0E1424]/85 via-[#141B2D]/68 to-[#0E1424]/88 md:bg-gradient-to-r md:from-[#0E1424]/92 md:via-[#141B2D]/72 md:to-[#141B2D]/35" />
            </div>
          )}
        </section>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="w-full relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted" size={20} aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('home.searchPlaceholder')}
            aria-label={t('home.searchPlaceholder')}
            className="w-full pl-12 pr-4 py-3.5 rounded-lg border border-[var(--color-line)] bg-surface text-ink placeholder:text-ink-muted focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors"
          />
        </form>

        {/* Lanjutkan membaca — langsung menuju chapter terakhir jika tersedia */}
        {history.length > 0 && (
          <div className="flex flex-col gap-4 text-left">
            <h2 className="text-2xl font-bold font-heading text-ink">{t('home.continueReading')}</h2>
            <div className="flex gap-4 overflow-x-auto pb-2 hide-scrollbar">
              {history.map((h) => {
                const targetUrl =
                  h.lastChapterNumber !== null
                    ? `/read/${h.comicId}/${h.lastChapterNumber}`
                    : `/comic/${h.comicId}`;
                const pct =
                  typeof h.progressPercent === 'number'
                    ? Math.max(5, Math.min(100, Math.round(h.progressPercent)))
                    : 30;
                return (
                  <Link key={h.comicId} to={targetUrl} className="w-36 sm:w-40 shrink-0 flex flex-col gap-1.5">
                    <ComicCard
                      title={h.title}
                      cover={h.cover || '/assets/Poster_1.jpeg'}
                      episode={
                        h.lastChapterNumber !== null
                          ? t('home.resumeChapter', { chapter: h.lastChapterNumber })
                          : undefined
                      }
                      badge={
                        h.lastChapterNumber !== null
                          ? t('home.chapterShort', { chapter: h.lastChapterNumber })
                          : undefined
                      }
                      hideStats
                    />
                    <div className="w-full h-[6px] rounded-full bg-ink/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Karya Kreator — karya author berdampingan dengan katalog Kitsu (M4) */}
        {creatorWorks.length > 0 && (
          <div className="flex flex-col gap-4 text-left">
            <h2 className="text-2xl font-bold font-heading text-ink">{t('home.creatorWorks')}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {creatorWorks.map((c) => (
                <Link key={c.id} to={`/comic/${c.id}`}>
                  <ComicCard
                    title={c.title}
                    cover={c.coverUrl || 'https://placehold.co/400x600'}
                    badge={t('detail.creatorBadge')}
                    hideStats
                  />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Sections */}
        <Section title={t('home.recommendation')} section={rekomendasi} onRetry={handleRetry} />
        <Section title={t('home.latestUpdate')} section={terakhirUpdate} onRetry={handleRetry} />
        <Section title={t('home.shounen')} section={shounen} onRetry={handleRetry} />
        <Section title={t('home.fantasy')} section={fantasi} onRetry={handleRetry} />

        <div className="flex justify-center mt-4">
          <Link to="/category" className="text-ink font-bold hover:underline flex items-center gap-1">
            {t('home.viewMore')}
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
};

// Sub-component for sections
const Section: React.FC<{
  title: string;
  section: SectionState;
  onRetry: () => void;
}> = ({ title, section, onRetry }) => {
  const { t } = useLanguage();
  const { mangas, loading, error } = section;

  return (
    <div className="flex flex-col gap-6 text-left min-h-50">
      <h2 className="text-2xl font-bold font-heading text-ink">{title}</h2>
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <ComicSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-start gap-3 bg-surface/60 border border-[var(--color-line)] rounded-xl p-6">
          <div className="flex items-center gap-2 text-red-500 font-semibold">
            <AlertCircle size={20} aria-hidden="true" />
            {t('common.loadError')}
          </div>
          <Button variant="outline" size="sm" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        </div>
      ) : mangas.length === 0 ? (
        <p className="text-ink-muted text-sm">{t('common.empty')}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {mangas.map((manga) => (
            <Link to={`/comic/${manga.mal_id}`} key={manga.mal_id}>
              <ComicCard
                title={manga.title}
                cover={manga.images?.webp?.image_url || manga.images?.jpg?.image_url || ''}
                episode={manga.chapters ? `Chapters: ${manga.chapters}` : 'Ongoing'}
                likes={(manga.score || 0).toString()}
                views={(manga.members || 0).toLocaleString()}
                isNew={manga.status === 'Publishing'}
              />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};
