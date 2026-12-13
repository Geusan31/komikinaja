/* eslint-disable react-refresh/only-export-components --
   Pola React context idiomatik: Provider (komponen) dan hook useTheme
   di file yang sama agar konteksnya mudah ditemukan. */
import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type DarkIntensity = 'gray' | 'amoled';
export type ResolvedTheme = 'light' | 'dark';

const MODE_STORAGE_KEY = 'komikinaja_theme_mode';
const INTENSITY_STORAGE_KEY = 'komikinaja_dark_intensity';
const LEGACY_NIGHT_KEY = 'komikinaja_night';

/** Malam hari lokal didefinisikan pukul 18:00 s.d. 05:59. */
export const isNightTime = (date: Date = new Date()): boolean => {
  const hour = date.getHours();
  return hour >= 18 || hour < 6;
};

/** Cek preferensi sistem operasi/browser (`prefers-color-scheme: dark`). */
export const getSystemPrefersDark = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/**
 * Tentukan tema akhir ('light' | 'dark') berdasarkan mode, waktu lokal (18.00–06.00),
 * serta preferensi sistem `prefers-color-scheme` saat mode 'auto'.
 */
export const resolveTheme = (
  mode: ThemeMode,
  date: Date = new Date(),
  prefersDark = false,
): ResolvedTheme => {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return isNightTime(date) || prefersDark ? 'dark' : 'light';
};

const getInitialMode = (): ThemeMode => {
  if (typeof window === 'undefined') return 'auto';
  const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
  if (stored === 'auto' || stored === 'light' || stored === 'dark') return stored;
  // Migrasi ringan dari preferensi lama di mode baca
  const legacy = window.localStorage.getItem(LEGACY_NIGHT_KEY);
  if (legacy === '1') return 'dark';
  return 'auto';
};

const getInitialIntensity = (): DarkIntensity => {
  if (typeof window === 'undefined') return 'gray';
  const stored = window.localStorage.getItem(INTENSITY_STORAGE_KEY);
  return stored === 'amoled' ? 'amoled' : 'gray';
};

export type ThemePreset = 'auto' | 'light' | 'slate' | 'amoled';

interface ThemeContextType {
  mode: ThemeMode;
  darkIntensity: DarkIntensity;
  resolvedTheme: ResolvedTheme;
  activePreset: ThemePreset;
  isAutoNight: boolean;
  setMode: (mode: ThemeMode) => void;
  setDarkIntensity: (intensity: DarkIntensity) => void;
  selectPreset: (preset: ThemePreset) => void;
  cycleQuickMode: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<ThemeMode>(getInitialMode);
  const [darkIntensity, setDarkIntensity] = useState<DarkIntensity>(getInitialIntensity);
  const [autoNight, setAutoNight] = useState<boolean>(() => isNightTime());
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemPrefersDark());

  const resolvedTheme: ResolvedTheme =
    mode === 'auto' ? (autoNight || systemDark ? 'dark' : 'light') : mode;

  const activePreset: ThemePreset =
    mode === 'auto'
      ? 'auto'
      : mode === 'light'
        ? 'light'
        : darkIntensity === 'amoled'
          ? 'amoled'
          : 'slate';

  // Perbarui deteksi waktu lokal tiap menit & dengarkan prefers-color-scheme saat mode otomatis aktif
  useEffect(() => {
    if (mode !== 'auto') return;
    const timer = window.setInterval(() => {
      setAutoNight(isNightTime());
    }, 60_000);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleMediaChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mediaQuery?.addEventListener?.('change', handleMediaChange);

    return () => {
      window.clearInterval(timer);
      mediaQuery?.removeEventListener?.('change', handleMediaChange);
    };
  }, [mode]);

  // Sinkronkan atribut DOM dan localStorage agar seluruh aplikasi mengikuti tema aktif
  useEffect(() => {
    window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    window.localStorage.setItem(INTENSITY_STORAGE_KEY, darkIntensity);
    window.localStorage.setItem(LEGACY_NIGHT_KEY, resolvedTheme === 'dark' ? '1' : '0');

    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.darkIntensity = darkIntensity;
    root.style.colorScheme = resolvedTheme;
  }, [mode, darkIntensity, resolvedTheme]);

  const selectPreset = (preset: ThemePreset) => {
    if (preset === 'auto') {
      setMode('auto');
      setDarkIntensity('gray');
      return;
    }
    if (preset === 'light') {
      setMode('light');
      return;
    }
    if (preset === 'slate') {
      setMode('dark');
      setDarkIntensity('gray');
      return;
    }
    setMode('dark');
    setDarkIntensity('amoled');
  };

  /** Quick 1-tap cycle: Auto → Cream Light → Slate Dark → AMOLED Black → Auto */
  const cycleQuickMode = () => {
    if (activePreset === 'auto') {
      selectPreset(resolvedTheme === 'dark' ? 'light' : 'slate');
    } else if (activePreset === 'light') {
      selectPreset('slate');
    } else if (activePreset === 'slate') {
      selectPreset('amoled');
    } else {
      selectPreset('auto');
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        mode,
        darkIntensity,
        resolvedTheme,
        activePreset,
        isAutoNight: autoNight || systemDark,
        setMode,
        setDarkIntensity,
        selectPreset,
        cycleQuickMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
};

