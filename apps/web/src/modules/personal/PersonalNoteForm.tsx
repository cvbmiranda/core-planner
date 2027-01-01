import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Flame,
  Heart,
  ShieldCheck,
  Sparkles,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react';
import type {
  CreatePersonalNoteRequest,
  PersonalNoteKind,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { AppSelect } from '../../shared/components/AppSelect';

export const PERSONAL_KINDS: {
  kind: PersonalNoteKind;
  label: string;
  placeholder: string;
  Icon: LucideIcon;
}[] = [
  {
    kind: 'motivation',
    label: 'Motivações',
    placeholder: 'Ex.: Construir autonomia financeira e saúde duradoura',
    Icon: Flame,
  },
  {
    kind: 'affirmation',
    label: 'Afirmações',
    placeholder: 'Ex.: Eu mantenho foco e consistência mesmo em dias difíceis',
    Icon: Sparkles,
  },
  {
    kind: 'strength',
    label: 'Forças',
    placeholder: 'Ex.: Capacidade analítica e facilidade de aprender rápido',
    Icon: ShieldCheck,
  },
  {
    kind: 'weakness',
    label: 'Fraquezas',
    placeholder: 'Ex.: Tendência a procrastinar tarefas sem prazo definido',
    Icon: Target,
  },
  {
    kind: 'gratitude',
    label: 'Gratidão',
    placeholder: 'Ex.: Sou grato pela saúde e pela conversa de hoje',
    Icon: Heart,
  },
];

interface PersonalNoteFormProps {
  defaultKind: PersonalNoteKind;
  onClose: () => void;
  onSubmit: (payload: CreatePersonalNoteRequest) => Promise<void>;
}

export function PersonalNoteForm({
  defaultKind,
  onClose,
  onSubmit,
}: PersonalNoteFormProps) {
  const [kind, setKind] = useState<PersonalNoteKind>(defaultKind);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const kindMeta = PERSONAL_KINDS.find((item) => item.kind === kind) ?? PERSONAL_KINDS[0];

  useEffect(() => {
    titleInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, submitting]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle || !trimmedContent) {
      setError('Informe título e conteúdo.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        kind,
        title: trimmedTitle,
        content: trimmedContent,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="personal-note-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="cp-section-enter w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.personal.iconPill}`}
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2
                id="personal-note-modal-title"
                className="text-base font-semibold tracking-tight"
              >
                Novo Registro
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Salve motivações, afirmações, forças ou pontos de melhoria.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fechar formulário de registro"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="personal-note-kind"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Categoria
              </label>
              <AppSelect
                id="personal-note-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as PersonalNoteKind)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {PERSONAL_KINDS.map((item) => (
                  <option key={item.kind} value={item.kind}>
                    {item.label}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label
                htmlFor="personal-note-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Título
              </label>
              <input
                ref={titleInputRef}
                id="personal-note-title"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Resumo curto"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="personal-note-content"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Conteúdo
            </label>
            <textarea
              id="personal-note-content"
              rows={3}
              required
              maxLength={1000}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              placeholder={kindMeta.placeholder}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
            >
              {submitting ? 'Salvando...' : 'Adicionar registro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
