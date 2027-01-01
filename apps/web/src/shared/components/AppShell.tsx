import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronsLeft,
  ChevronsRight,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { ToggleableModuleId, User } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../theme/moduleTheme';
import { BrandMark } from './BrandMark';
import { CommandPaletteModal } from './CommandPaletteModal';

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
  { id: 'reading', label: 'Mídia & Lazer' },
  { id: 'meals', label: 'Saúde' },
  { id: 'personal', label: 'Pessoal' },
  { id: 'account', label: 'Conta' },
];

const GRID_COLS_CLASS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function isModuleVisible(id: NavSection, visibleModules?: ToggleableModuleId[]): boolean {
  if (id === 'home' || id === 'account') return true;
  if (!visibleModules) return true;
  return visibleModules.includes(id);
}

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  title?: string;
  user?: User | null;
  avatarUrl?: string | null;
  visibleModules?: ToggleableModuleId[];
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'core-planner:sidebar-collapsed';

function readSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function AppShell({
  activeSection,
  onSelectSection,
  title = 'Core Planner',
  user,
  avatarUrl,
  visibleModules,
  children,
}: AppShellProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const triggerQuickCapture = () => {
    setMoreOpen(false);
    setPaletteOpen(false);
    if (activeSection !== 'home') {
      onSelectSection('home');
      window.setTimeout(() => {
        window.dispatchEvent(new Event('core-planner:focus-quick-capture'));
      }, 120);
    } else {
      window.dispatchEvent(new Event('core-planner:focus-quick-capture'));
    }
  };

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (event.altKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        triggerQuickCapture();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  });
  const activeTheme = MODULE_THEMES[activeSection];

  const primaryItems = useMemo(
    () => PRIMARY_ITEMS.filter((item) => isModuleVisible(item.id, visibleModules)),
    [visibleModules]
  );

  const secondaryItems = useMemo(
    () => SECONDARY_ITEMS.filter((item) => isModuleVisible(item.id, visibleModules)),
    [visibleModules]
  );

  const isSecondaryActive = secondaryItems.some((item) => item.id === activeSection);
  const mobileGridClass =
    GRID_COLS_CLASS[Math.min(5, Math.max(2, primaryItems.length + 1))] ?? 'grid-cols-5';
  const initials = getInitials(user?.name);
  const displayName = user?.name?.trim() || 'Minha conta';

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
    <div className="flex min-h-dvh w-full max-w-full flex-col bg-[var(--surface-page)] text-[var(--text-primary)] md:h-dvh md:flex-row md:overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Pular para o conteúdo principal
      </a>

      {/* Desktop sidebar (collapsible floating icon rail -> full 2-level navigation) */}
      <aside
        className={`hidden shrink-0 border-slate-200/90 bg-[var(--surface-card)] transition-[width] duration-200 dark:border-slate-800 md:my-3 md:ml-3 md:flex md:h-[calc(100%-1.5rem)] md:flex-col md:rounded-3xl md:border md:shadow-sm ${
          sidebarCollapsed ? 'w-[74px] items-center px-2.5 py-3.5' : 'w-64 p-4'
        }`}
      >
        {sidebarCollapsed ? (
          <>
            {/* Top expand chevron + circular Quick Capture "+" */}
            <div className="mb-3 flex shrink-0 flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ChevronsRight className="h-4.5 w-4.5" strokeWidth={1.8} />
              </button>

              <button
                type="button"
                onClick={triggerQuickCapture}
                aria-label="Captura rápida (Alt+N)"
                title="Captura rápida (Alt+N)"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm ring-4 ring-indigo-500/15 transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:ring-indigo-400/20 dark:hover:bg-indigo-400"
              >
                <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Navegação principal"
              className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-y-auto py-1"
            >
              {primaryItems.map((item) => {
                const active = item.id === activeSection;
                const itemTheme = MODULE_THEMES[item.id];
                const ItemIcon = itemTheme.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={item.label}
                    title={item.label}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                      active
                        ? `${itemTheme.navActive} shadow-sm`
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                    }`}
                  >
                    <ItemIcon
                      aria-hidden="true"
                      className={`h-5 w-5 ${active ? 'text-white' : ''}`}
                      strokeWidth={1.75}
                    />
                  </button>
                );
              })}

              {secondaryItems.some((item) => item.id !== 'account') && (
                <>
                  <div
                    aria-hidden="true"
                    className="my-1 h-px w-7 bg-slate-200 dark:bg-slate-800"
                  />
                  {secondaryItems
                    .filter((item) => item.id !== 'account')
                    .map((item) => {
                      const active = item.id === activeSection;
                      const itemTheme = MODULE_THEMES[item.id];
                      const ItemIcon = itemTheme.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          aria-label={item.label}
                          title={item.label}
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                            active
                              ? `${itemTheme.navActive} shadow-sm`
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                          }`}
                        >
                          <ItemIcon
                            aria-hidden="true"
                            className={`h-5 w-5 ${active ? 'text-white' : ''}`}
                            strokeWidth={1.75}
                          />
                        </button>
                      );
                    })}
                </>
              )}
            </nav>

            <div className="mt-2 flex shrink-0 flex-col items-center gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Abrir busca rápida (Ctrl+K)"
                title="Busca rápida (Ctrl+K)"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <Search className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => handleSelect('account')}
                aria-current={activeSection === 'account' ? 'page' : undefined}
                aria-label={`Conta e perfil de ${displayName}`}
                title={`Conta — ${displayName}`}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                  activeSection === 'account'
                    ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900'
                    : 'hover:ring-2 hover:ring-slate-300 dark:hover:ring-slate-700'
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`Foto de ${displayName}`}
                    className="h-9 w-9 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300"
                  >
                    {initials}
                  </span>
                )}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 px-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandMark className="h-7 w-7 shrink-0" />
                <span className="truncate text-lg font-semibold tracking-tight">
                  {title}
                </span>
              </div>
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label="Recolher barra lateral"
                title="Recolher barra lateral"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ChevronsLeft className="h-4.5 w-4.5" strokeWidth={1.8} />
              </button>
            </div>

            <div className="mb-4 flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Abrir busca rápida (Ctrl+K)"
                className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Search
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">Ir para...</span>
                </span>
                <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                  Ctrl+K
                </kbd>
              </button>
              <button
                type="button"
                onClick={triggerQuickCapture}
                aria-label="Captura rápida (Alt+N)"
                title="Captura rápida (Alt+N)"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                <Plus className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Navegação principal"
              className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1"
            >
              <div className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Essenciais
                </p>
                {primaryItems.map((item) => {
                  const active = item.id === activeSection;
                  const itemTheme = MODULE_THEMES[item.id];
                  const ItemIcon = itemTheme.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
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

              {secondaryItems.some((item) => item.id !== 'account') && (
                <div className="space-y-1">
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Estilo de Vida
                  </p>
                  {secondaryItems
                    .filter((item) => item.id !== 'account')
                    .map((item) => {
                      const active = item.id === activeSection;
                      const itemTheme = MODULE_THEMES[item.id];
                      const ItemIcon = itemTheme.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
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
              )}
            </nav>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleSelect('account')}
                aria-current={activeSection === 'account' ? 'page' : undefined}
                aria-label={`Conta e perfil de ${displayName}`}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                  activeSection === 'account'
                    ? 'bg-slate-100 ring-1 ring-slate-300 dark:bg-slate-800 dark:ring-slate-700'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`Foto de ${displayName}`}
                    className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300"
                  >
                    {initials}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                    {displayName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Perfil, tema e preferências
                  </p>
                </div>
              </button>
            </div>
          </>
        )}
      </aside>

      {/* Main content area (scrolls independently on desktop) */}
      <div className="flex min-w-0 flex-1 flex-col md:h-full md:overflow-y-auto">
        {/* Accent top bar */}
        <div
          className={`h-1 w-full shrink-0 transition-colors duration-150 ${activeTheme.accentBg}`}
        />

        {/* Mobile-first top header */}
        <header className="sticky top-0 z-20 flex h-14 min-w-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="truncate text-sm font-semibold tracking-tight">{title}</span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${activeTheme.badge}`}
            >
              {activeTheme.label}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelect('account')}
            aria-label={`Abrir perfil de ${displayName}`}
            className="inline-flex min-h-11 max-w-36 shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-2.5 pl-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`Foto de ${displayName}`}
                className="h-7 w-7 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300"
              >
                {initials}
              </span>
            )}
            <span className="truncate">{displayName.split(' ')[0]}</span>
          </button>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pt-5 pb-24 md:px-8 md:py-8"
        >
          <div key={activeSection} className="cp-section-enter min-w-0">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile "Mais" accessible drawer */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end bg-slate-900/15 backdrop-blur-[3px] dark:bg-black/65 md:hidden"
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
              {secondaryItems.map((item) => {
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

      {/* Mobile bottom navigation (zero horizontal overflow) */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
      >
        <ul className={`grid ${mobileGridClass}`}>
          {primaryItems.map((item) => {
            const active = item.id === activeSection && !moreOpen;
            const itemTheme = MODULE_THEMES[item.id];
            const ItemIcon = itemTheme.icon;
            return (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 ${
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
              className={`flex min-h-11 w-full min-w-0 flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 ${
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
      {paletteOpen && (
        <CommandPaletteModal
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onSelectSection={handleSelect}
        />
      )}
    </div>
  );
}
