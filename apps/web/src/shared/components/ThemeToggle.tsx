import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'}
      aria-pressed={isDark}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      {isDark ? (
        <>
          <Sun aria-hidden="true" className="h-4 w-4 text-amber-400" strokeWidth={1.75} />
          <span>Claro</span>
        </>
      ) : (
        <>
          <Moon
            aria-hidden="true"
            className="h-4 w-4 text-indigo-600"
            strokeWidth={1.75}
          />
          <span>Escuro</span>
        </>
      )}
    </button>
  );
}
