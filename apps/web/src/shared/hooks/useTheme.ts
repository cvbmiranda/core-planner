import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
export type NamedThemePreset = 'paper' | 'sage' | 'midnight' | 'espresso';
export type ThemeSelection = 'auto' | NamedThemePreset;

export interface ThemePresetMeta {
  id: ThemeSelection;
  label: string;
  description: string;
  mode: 'auto' | Theme;
  swatches: [string, string, string];
}

export const THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'auto',
    label: 'Automático',
    description: 'Segue o sistema operacional',
    mode: 'auto',
    swatches: ['#f7f5f0', '#0f172a', '#4f46e5'],
  },
  {
    id: 'paper',
    label: 'Papel Editorial',
    description: 'Claro quente de leitura',
    mode: 'light',
    swatches: ['#f7f5f0', '#ffffff', '#4f46e5'],
  },
  {
    id: 'sage',
    label: 'Sálvia',
    description: 'Claro sereno e suave',
    mode: 'light',
    swatches: ['#f1f5f2', '#ffffff', '#059669'],
  },
  {
    id: 'midnight',
    label: 'Meia-noite',
    description: 'Escuro profundo e nítido',
    mode: 'dark',
    swatches: ['#020617', '#0f172a', '#818cf8'],
  },
  {
    id: 'espresso',
    label: 'Cacau Noturno',
    description: 'Escuro quente de baixo brilho',
    mode: 'dark',
    swatches: ['#120f0d', '#1d1815', '#f59e0b'],
  },
];

const STORAGE_KEY = 'core-planner-theme';
const THEME_EVENT = 'core-planner-theme-change';

function normalizeStoredSelection(raw: string | null): ThemeSelection {
  if (raw === 'paper' || raw === 'light') return 'paper';
  if (raw === 'sage') return 'sage';
  if (raw === 'midnight' || raw === 'dark') return 'midnight';
  if (raw === 'espresso') return 'espresso';
  return 'auto';
}

function readStoredSelection(): ThemeSelection {
  if (typeof window === 'undefined') {
    return 'auto';
  }
  try {
    return normalizeStoredSelection(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

function readSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveEffectivePreset(
  selection: ThemeSelection,
  systemTheme: Theme
): NamedThemePreset {
  if (selection === 'auto') {
    return systemTheme === 'dark' ? 'midnight' : 'paper';
  }
  return selection;
}

function isDarkPreset(preset: NamedThemePreset): boolean {
  return preset === 'midnight' || preset === 'espresso';
}

export function useTheme() {
  const [selection, setSelection] = useState<ThemeSelection>(readStoredSelection);
  const [systemTheme, setSystemTheme] = useState<Theme>(readSystemTheme);

  const activePreset = resolveEffectivePreset(selection, systemTheme);
  const theme: Theme = isDarkPreset(activePreset) ? 'dark' : 'light';
  const isSystemTheme = selection === 'auto';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('data-theme', activePreset);
  }, [theme, activePreset]);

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
      setSelection(readStoredSelection());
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

  const setPreset = useCallback((next: ThemeSelection) => {
    try {
      if (next === 'auto') {
        window.localStorage.removeItem(STORAGE_KEY);
      } else {
        window.localStorage.setItem(STORAGE_KEY, next);
      }
    } catch {
      // Ignore storage access errors
    }
    setSelection(next);
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const setTheme = useCallback(
    (next: Theme) => {
      setPreset(next === 'dark' ? 'midnight' : 'paper');
    },
    [setPreset]
  );

  const toggleTheme = useCallback(() => {
    setPreset(theme === 'dark' ? 'paper' : 'midnight');
  }, [theme, setPreset]);

  const useSystemTheme = useCallback(() => {
    setPreset('auto');
  }, [setPreset]);

  return {
    theme,
    preset: selection,
    activePreset,
    isSystemTheme,
    setTheme,
    setPreset,
    toggleTheme,
    useSystemTheme,
  };
}
