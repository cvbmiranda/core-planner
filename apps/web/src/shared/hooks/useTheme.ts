import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'core-planner-theme';
const THEME_EVENT = 'core-planner-theme-change';

function readStoredTheme(): Theme | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : null;
}

function readSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [storedTheme, setStoredTheme] = useState<Theme | null>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<Theme>(readSystemTheme);

  const theme: Theme = storedTheme ?? systemTheme;
  const isSystemTheme = storedTheme === null;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };

    const handleSync = () => {
      setStoredTheme(readStoredTheme());
      setSystemTheme(readSystemTheme());
    };

    mediaQuery?.addEventListener('change', handleMediaChange);
    window.addEventListener(THEME_EVENT, handleSync);
    window.addEventListener('storage', handleSync);

    return () => {
      mediaQuery?.removeEventListener('change', handleMediaChange);
      window.removeEventListener(THEME_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const setTheme = useCallback((next: Theme) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    setStoredTheme(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [theme, setTheme]);

  const useSystemTheme = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setStoredTheme(null);
    setSystemTheme(readSystemTheme());
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  return { theme, isSystemTheme, setTheme, toggleTheme, useSystemTheme };
}
