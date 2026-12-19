import { useState, type FormEvent } from 'react';
import type {
  CreatePersonalNoteRequest,
  PersonalNoteKind,
} from '@core-planner/shared-types';

export const PERSONAL_KINDS: {
  kind: PersonalNoteKind;
  label: string;
  placeholder: string;
}[] = [
  {
    kind: 'motivation',
    label: 'Motivações',
    placeholder: 'Ex.: Construir autonomia financeira e saúde duradoura',
  },
  {
    kind: 'affirmation',
    label: 'Afirmações',
    placeholder: 'Ex.: Eu mantenho foco e consistência mesmo em dias difíceis',
  },
  {
    kind: 'strength',
    label: 'Forças',
    placeholder: 'Ex.: Capacidade analítica e facilidade de aprender rápido',
  },
  {
    kind: 'weakness',
    label: 'Fraquezas',
    placeholder: 'Ex.: Tendência a procrastinar tarefas sem prazo definido',
  },
];

interface PersonalNoteFormProps {
  defaultKind: PersonalNoteKind;
  onSubmit: (payload: CreatePersonalNoteRequest) => Promise<void>;
}

export function PersonalNoteForm({ defaultKind, onSubmit }: PersonalNoteFormProps) {
  const [kind, setKind] = useState<PersonalNoteKind>(defaultKind);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kindMeta = PERSONAL_KINDS.find((item) => item.kind === kind) ?? PERSONAL_KINDS[0];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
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
      setTitle('');
      setContent('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold tracking-tight">Novo Registro</h2>
      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Categoria
            </label>
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as PersonalNoteKind)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {PERSONAL_KINDS.map((item) => (
                <option key={item.kind} value={item.kind}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Título
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Resumo curto"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Conteúdo
          </label>
          <textarea
            rows={2}
            required
            maxLength={1000}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder={kindMeta.placeholder}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {submitting ? 'Salvando...' : '+ Adicionar'}
          </button>
        </div>
      </form>
    </section>
  );
}
