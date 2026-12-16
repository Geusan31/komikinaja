import React, { useState, useEffect } from 'react';
import { Bell, Menu, X, Coins, Sun, Moon, PenSquare, LogIn } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { getCoinBalance } from '../services/wallet';
import Logo from '../assets/logo_komikinaja.png';

export const Navbar: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { activePreset, resolvedTheme, cycleQuickMode } = useTheme();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [coinBalance, setCoinBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const updateBalance = () => {
      getCoinBalance(user.id).then((b) => {
        if (!cancelled) setCoinBalance(b);
      });
    };
    updateBalance();
    window.addEventListener('storage', updateBalance);
    window.addEventListener('focus', updateBalance);
    window.addEventListener('komikinaja:wallet-changed', updateBalance);
    return () => {
      cancelled = true;
      window.removeEventListener('storage', updateBalance);
      window.removeEventListener('focus', updateBalance);
      window.removeEventListener('komikinaja:wallet-changed', updateBalance);
    };
  }, [user]);

  const displayBalance = user ? (coinBalance ?? 0) : 0;
  const themeLabel =
    activePreset === 'auto'
      ? t('theme.auto')
      : activePreset === 'light'
        ? t('theme.light')
        : activePreset === 'amoled'
          ? t('theme.amoled')
          : t('theme.darkGray');
  const themeShortBadge =
    activePreset === 'auto'
      ? 'Auto'
      : activePreset === 'light'
        ? 'Cream'
        : activePreset === 'amoled'
          ? 'AMOLED'
          : 'Slate';

  return (
    <nav className="w-full bg-[var(--color-nav)] px-4 md:px-8 py-3.5 flex flex-col sticky top-0 z-50 shadow-sm border-b border-white/10">
      <div className="flex items-center justify-between w-full min-h-11">
        <div className="flex items-center gap-4 md:gap-10">
          <button
            type="button"
            className="md:hidden text-[#F4EFE6] p-2 -ml-2 rounded-lg hover:bg-white/10 transition-colors cursor-pointer min-w-11 min-h-11 flex items-center justify-center"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? t('nav.closeMenu') : t('nav.menu')}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

          <Link to="/" className="flex items-center">
            <img src={Logo} alt="KomikinAja Logo" className="h-8 md:h-9 object-contain" />
          </Link>

          <div className="hidden md:flex items-center gap-7 font-semibold text-sm">
            <Link to="/" className="text-[#F4EFE6] hover:text-amber-100 transition-colors">
              {t('nav.recommendation')}
            </Link>
            <Link to="/trending" className="text-[#F4EFE6] hover:text-amber-100 transition-colors">
              {t('nav.trending')}
            </Link>
            <Link to="/category" className="text-[#F4EFE6] hover:text-amber-100 transition-colors">
              {t('nav.category')}
            </Link>
            <Link to="/community" className="text-[#F4EFE6] hover:text-amber-100 transition-colors">
              {t('nav.community')}
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          {user && (
            <Link
              to="/wallet"
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-10 rounded-lg bg-white/10 hover:bg-white/15 text-[#F4EFE6] transition-colors text-xs font-semibold border border-white/15"
              title={`${t('nav.wallet')} (DEMO)`}
              aria-label={`${t('nav.wallet')} (DEMO)`}
            >
              <Coins size={14} className="text-amber-300" aria-hidden="true" />
              <span>{displayBalance}</span>
              <span className="text-[10px] text-amber-200 font-bold uppercase tracking-wider px-1 py-0.5 rounded bg-amber-300/15 hidden sm:inline">
                DEMO
              </span>
            </Link>
          )}

          {/* Quick Theme Toggle & Preset (F05: Cream Light, Slate Dark, AMOLED Black, Auto) */}
          <button
            type="button"
            onClick={cycleQuickMode}
            title={t('theme.toggleLabel', { mode: themeLabel })}
            aria-label={t('theme.toggleLabel', { mode: themeLabel })}
            className="relative flex items-center justify-center min-w-10 min-h-10 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#F4EFE6] transition-colors border border-white/15 cursor-pointer gap-1.5"
          >
            {resolvedTheme === 'dark' ? (
              <Moon size={17} aria-hidden="true" />
            ) : (
              <Sun size={17} aria-hidden="true" />
            )}
            <span className="text-[11px] font-bold tracking-tight text-amber-200">
              {themeShortBadge}
            </span>
          </button>

          {/* Akses cepat Studio Author (F10) hanya untuk author */}
          {user?.role === 'author' && (
            <Link
              to="/add-comic"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 min-h-10 rounded-lg bg-white/10 hover:bg-white/15 text-[#F4EFE6] border border-white/15 text-xs font-semibold transition-colors"
            >
              <PenSquare size={15} aria-hidden="true" />
              <span>{t('nav.uploadDemo')}</span>
            </Link>
          )}

          {/* Notifikasi belum berfungsi (butuh backend) — dinonaktifkan dengan jelas */}
          <button
            type="button"
            disabled
            title={t('common.soon')}
            aria-label={t('nav.notifications')}
            className="text-[#F4EFE6] opacity-50 cursor-not-allowed min-w-10 min-h-10 flex items-center justify-center"
          >
            <Bell size={20} />
          </button>

          {user ? (
            <Link
              to="/profile"
              aria-label={t('profile.account')}
              className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#F4EFE6] hover:ring-2 ring-offset-2 ring-amber-200 transition-all bg-white shrink-0"
            >
              <img
                src={user.avatar || 'https://placehold.co/100x100/1F2544/FFFFFF/png?text=U'}
                alt="Profile"
                className="w-full h-full object-cover"
              />
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-10 rounded-lg bg-[#F4EFE6] text-[#1F2544] hover:bg-white text-xs font-bold transition-colors shrink-0"
            >
              <LogIn size={14} aria-hidden="true" />
              <span>{t('nav.loginGuest')}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="md:hidden flex flex-col gap-1.5 mt-3 pt-3 border-t border-white/15 font-semibold text-sm">
          <Link
            to="/"
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 transition-colors"
          >
            {t('nav.recommendation')}
          </Link>
          <Link
            to="/trending"
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 transition-colors"
          >
            {t('nav.trending')}
          </Link>
          <Link
            to="/category"
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 transition-colors"
          >
            {t('nav.category')}
          </Link>
          <Link
            to="/community"
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 transition-colors"
          >
            {t('nav.community')}
          </Link>
          {user?.role === 'author' && (
            <Link
              to="/add-comic"
              onClick={() => setIsMobileMenuOpen(false)}
              className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 flex items-center gap-2 transition-colors"
            >
              <PenSquare size={16} aria-hidden="true" />
              <span>{t('nav.uploadDemo')}</span>
            </Link>
          )}
          {user?.role === 'author' && (
            <Link
              to="/wallet"
              onClick={() => setIsMobileMenuOpen(false)}
              className="text-[#F4EFE6] hover:text-amber-100 hover:bg-white/10 rounded-lg px-3 py-2.5 flex items-center gap-2 mt-1 border-t border-white/15 font-semibold transition-colors"
            >
              <Coins size={16} className="text-amber-300" aria-hidden="true" />
              <span>
                {t('nav.wallet')} ({displayBalance} {t('nav.coins')})
              </span>
            </Link>
          )}
        </div>
      )}
    </nav>
  );
};
