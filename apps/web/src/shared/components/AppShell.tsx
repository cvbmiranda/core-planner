import type { ReactNode } from 'react';
import { ThemeToggle } from './ThemeToggle';

export type NavSection =
  | 'home'
  | 'habits'
  | 'finances'
  | 'shopping'
  | 'reading'
  | 'meals'
  | 'personal'
  | 'account';

interface NavItem {
  id: NavSection;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Início' },
  { id: 'habits', label: 'Hábitos' },
  { id: 'finances', label: 'Finanças' },
  { id: 'shopping', label: 'Compras' },
  { id: 'reading', label: 'Leitura' },
  { id: 'meals', label: 'Alimentação' },
  { id: 'personal', label: 'Pessoal' },
  { id: 'account', label: 'Conta' },
];

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  title?: string;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  title = 'Core Planner',
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex md:flex-col">
        <div className="mb-6 flex items-center justify-between">
          <span className="text-lg font-semibold tracking-tight">{title}</span>
        </div>
        <nav aria-label="Navegação principal" className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const active = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="pt-4">
          <ThemeToggle />
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile-first top header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 md:hidden">
          <span className="text-base font-semibold tracking-tight">{title}</span>
          <ThemeToggle />
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-24 md:px-8 md:py-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-20 overflow-x-auto border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <ul className="flex min-w-max items-center justify-around px-1">
          {NAV_ITEMS.map((item) => {
            const active = item.id === activeSection;
            return (
              <li key={item.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
