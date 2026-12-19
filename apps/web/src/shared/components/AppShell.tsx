import { useEffect, useState, type ReactNode } from 'react';
import { MoreHorizontal, X } from 'lucide-react';
import { MODULE_THEMES } from '../theme/moduleTheme';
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

const PRIMARY_ITEMS: NavItem[] = [
  { id: 'home', label: 'Início' },
  { id: 'habits', label: 'Hábitos' },
  { id: 'finances', label: 'Finanças' },
  { id: 'shopping', label: 'Compras' },
];

const SECONDARY_ITEMS: NavItem[] = [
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
  const [moreOpen, setMoreOpen] = useState(false);
  const activeTheme = MODULE_THEMES[activeSection];
  const ActiveIcon = activeTheme.icon;
  const isSecondaryActive = SECONDARY_ITEMS.some((item) => item.id === activeSection);

  useEffect(() => {
    if (!moreOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moreOpen]);

  const handleSelect = (section: NavSection) => {
    onSelectSection(section);
    setMoreOpen(false);
  };

  return (
    <div className="flex min-h-dvh w-full max-w-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex-row">
      {/* Desktop sidebar (2-level grouped navigation) */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:flex md:flex-col">
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <span
            aria-hidden="true"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${activeTheme.iconPill}`}
          >
            <ActiveIcon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="truncate text-lg font-semibold tracking-tight">{title}</span>
        </div>

        <nav aria-label="Navegação principal" className="flex flex-1 flex-col gap-5">
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Essenciais
            </p>
            {PRIMARY_ITEMS.map((item) => {
              const active = item.id === activeSection;
              const itemTheme = MODULE_THEMES[item.id];
              const ItemIcon = itemTheme.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                    active
                      ? itemTheme.navActive
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <ItemIcon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${active ? 'text-white' : itemTheme.accentText}`}
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Estilo de Vida & Conta
            </p>
            {SECONDARY_ITEMS.map((item) => {
              const active = item.id === activeSection;
              const itemTheme = MODULE_THEMES[item.id];
              const ItemIcon = itemTheme.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                    active
                      ? itemTheme.navActive
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <ItemIcon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 ${active ? 'text-white' : itemTheme.accentText}`}
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <ThemeToggle />
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Accent top bar */}
        <div
          className={`h-1 w-full shrink-0 transition-colors duration-150 ${activeTheme.accentBg}`}
        />

        {/* Mobile-first top header */}
        <header className="sticky top-0 z-20 flex h-14 min-w-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${activeTheme.iconPill}`}
            >
              <ActiveIcon className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="truncate text-sm font-semibold tracking-tight">{title}</span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${activeTheme.badge}`}
            >
              {activeTheme.label}
            </span>
          </div>
          <div className="shrink-0">
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-8 md:py-8">
          <div key={activeSection} className="cp-section-enter min-w-0">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile "Mais" accessible drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-slate-950/50 backdrop-blur-xs md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mais módulos"
            onClick={(event) => event.stopPropagation()}
            className="cp-section-enter w-full rounded-t-2xl border-t border-slate-200 bg-white p-4 pb-20 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Mais módulos
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Fechar menu Mais"
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Fechar</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {SECONDARY_ITEMS.map((item) => {
                const active = item.id === activeSection;
                const itemTheme = MODULE_THEMES[item.id];
                const ItemIcon = itemTheme.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                      active
                        ? `${itemTheme.navActive} border-transparent`
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ItemIcon
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 ${active ? 'text-white' : itemTheme.accentText}`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Mobile bottom navigation (fixed 5-column grid, zero horizontal overflow) */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <ul className="grid grid-cols-5">
          {PRIMARY_ITEMS.map((item) => {
            const active = item.id === activeSection && !moreOpen;
            const itemTheme = MODULE_THEMES[item.id];
            const ItemIcon = itemTheme.icon;
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                    active
                      ? itemTheme.mobileActive
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <ItemIcon
                    className="h-5 w-5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate px-1">{item.label}</span>
                </button>
              </li>
            );
          })}

          <li className="min-w-0">
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              aria-expanded={moreOpen}
              aria-label="Abrir mais módulos"
              className={`flex w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                moreOpen || isSecondaryActive
                  ? activeTheme.mobileActive
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <MoreHorizontal
                className="h-5 w-5 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate px-1">Mais</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
