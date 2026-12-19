import { useState, type FormEvent } from 'react';
import type { CreateBookRequest } from '@core-planner/shared-types';
import { getLocalTodayKey } from '../../shared/utils/date';

interface BookFormProps {
  onSubmit: (payload: CreateBookRequest) => Promise<void>;
}

export function BookForm({ onSubmit }: BookFormProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [currentPage, setCurrentPage] = useState('0');
  const [startedAt, setStartedAt] = useState<string>(getLocalTodayKey);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const total = Number(totalPages);
    const current = Number(currentPage || 0);

    if (!title.trim() || !author.trim()) {
      setError('Informe título e autor do livro.');
      return;
    }
    if (!Number.isInteger(total) || total <= 0) {
      setError('Total de páginas deve ser um número inteiro positivo.');
      return;
    }
    if (!Number.isInteger(current) || current < 0 || current > total) {
      setError('Página atual deve estar entre 0 e o total de páginas.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        title: title.trim(),
        author: author.trim(),
        total_pages: total,
        current_page: current,
        started_at: startedAt,
      });
      setTitle('');
      setAuthor('');
      setTotalPages('');
      setCurrentPage('0');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar livro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold tracking-tight">Adicionar Livro</h2>
      <form onSubmit={handleSubmit} className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Título
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: Hábitos Atômicos"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Autor
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={author}
              onChange={(event) => setAuthor(event.target.value)}
              placeholder="Ex.: James Clear"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Total de páginas
            </label>
            <input
              type="number"
              required
              min={1}
              step={1}
              value={totalPages}
              onChange={(event) => setTotalPages(event.target.value)}
              placeholder="320"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Página atual
            </label>
            <input
              type="number"
              min={0}
              step={1}
              value={currentPage}
              onChange={(event) => setCurrentPage(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Início
            </label>
            <input
              type="date"
              required
              value={startedAt}
              onChange={(event) => {
                if (event.target.value) {
                  setStartedAt(event.target.value);
                }
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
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
            {submitting ? 'Salvando...' : '+ Adicionar livro'}
          </button>
        </div>
      </form>
    </section>
  );
}
