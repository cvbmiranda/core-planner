import { useEffect, useMemo, useRef, useState } from 'react';
import { Palette, Search, X } from 'lucide-react';
import { THEME_PRESETS, useTheme, type ThemeSelection } from '../hooks/useTheme';
import { MODULE_THEMES } from '../theme/moduleTheme';
import type { NavSection } from './AppShell';

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onSelectSection: (section: NavSection) => void;
}

interface PaletteCommand {
  id: string;
  label: string;
  group: 'Navegação' | 'Temas';
  keywords: string;
  run: () => void;
}

const NAV_COMMANDS: Array<{ id: NavSection; label: string; keywords: string }> = [
  {
    id: 'home',
    label: 'Início (Hoje, Captura Rápida e Agenda)',
    keywords: 'inicio home hoje agenda captura revisao',
  },
  {
    id: 'habits',
    label: 'Hábitos & Foco (Checklist, Mapa Anual e Pomodoro)',
    keywords: 'habitos foco pomodoro estudos consistencia',
  },
  {
    id: 'finances',
    label: 'Finanças (Extrato, Metas, CSV/OFX e Cofre)',
    keywords: 'financas dinheiro saldo contas cofre extrato',
  },
  {
    id: 'shopping',
    label: 'Compras (Listas e Recorrências)',
    keywords: 'compras mercado lista cardapio',
  },
  {
    id: 'reading',
    label: 'Mídia & Lazer (Livros, Filmes, Séries e Jogos)',
    keywords: 'leitura livros filmes series jogos midia',
  },
  {
    id: 'meals',
    label: 'Saúde (Cardápio, Sono, Água, Treino e Corpo)',
    keywords: 'saude alimentacao dieta sono agua treino remedios corpo',
  },
  {
    id: 'personal',
    label: 'Desenvolvimento Pessoal (Diário, Idiomas e Espiritualidade)',
    keywords: 'pessoal diario gratidao idiomas espiritualidade respiracao',
  },
  {
    id: 'account',
    label: 'Conta e Perfil (Tema, Cofre PIN, Planos e Dados)',
    keywords: 'conta perfil senha tema cofre exportar planos',
  },
];

export function CommandPaletteModal({
  open,
  onClose,
  onSelectSection,
}: CommandPaletteModalProps) {
  const { setPreset } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const commands = useMemo<PaletteCommand[]>(() => {
    const navList: PaletteCommand[] = NAV_COMMANDS.map((item) => ({
      id: `nav:${item.id}`,
      label: item.label,
      group: 'Navegação',
      keywords: item.keywords,
      run: () => {
        onSelectSection(item.id);
        onClose();
      },
    }));

    const themeList: PaletteCommand[] = THEME_PRESETS.map((preset) => ({
      id: `theme:${preset.id}`,
      label: `Tema: ${preset.label} (${preset.description})`,
      group: 'Temas',
      keywords: `tema aparencia escuro claro ${preset.label} ${preset.id}`,
      run: () => {
        setPreset(preset.id as ThemeSelection);
        onClose();
      },
    }));

    return [...navList, ...themeList];
  }, [onSelectSection, onClose, setPreset]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(needle) ||
        cmd.keywords.toLowerCase().includes(needle)
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev + 1) % filtered.length : 0
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (event.key === 'Enter' && filtered[activeIndex]) {
        event.preventDefault();
        filtered[activeIndex].run();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida e comandos"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/35 px-4 pt-16 backdrop-blur-[2px] dark:bg-black/70"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-3.5 py-2.5 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Ir para módulo ou trocar tema..."
            aria-label="Buscar módulo ou comando"
            className="min-h-10 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum módulo ou comando encontrado para &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul role="listbox" aria-label="Resultados da busca">
              {filtered.map((cmd, idx) => {
                const isActive = idx === activeIndex;
                const navId = cmd.id.startsWith('nav:')
                  ? (cmd.id.slice(4) as NavSection)
                  : null;
                const Icon = navId ? MODULE_THEMES[navId].icon : Palette;
                return (
                  <li key={cmd.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={cmd.run}
                      className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-4 w-4 shrink-0 text-slate-400"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className="truncate">{cmd.label}</span>
                      </span>
                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {cmd.group}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-3.5 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          <span>Use ↑ ↓ para navegar e Enter para abrir</span>
          <span>ESC para fechar</span>
        </div>
      </div>
    </div>
  );
}
