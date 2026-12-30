import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { CreateBookRequest } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';

interface BookFormProps {
  onClose: () => void;
  onSubmit: (payload: CreateBookRequest) => Promise<void>;
}

export function BookForm({ onClose, onSubmit }: BookFormProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('');
  const [currentPage, setCurrentPage] = useState('0');
  const [startedAt, setStartedAt] = useState<string>(getLocalTodayKey);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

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
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar livro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-modal-title"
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
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
            >
              <BookOpen className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2
                id="book-modal-title"
                className="text-base font-semibold tracking-tight"
              >
                Novo Livro
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cadastre uma leitura para acompanhar progresso, ritmo e citações.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fechar formulário de livro"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="book-title"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Título
              </label>
              <input
                ref={titleInputRef}
                id="book-title"
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex.: Hábitos Atômicos"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label
                htmlFor="book-author"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Autor
              </label>
              <input
                id="book-author"
                type="text"
                required
                maxLength={120}
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="Ex.: James Clear"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="book-total-pages"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Total de páginas
              </label>
              <input
                id="book-total-pages"
                type="number"
                required
                min={1}
                step={1}
                value={totalPages}
                onChange={(event) => setTotalPages(event.target.value)}
                placeholder="320"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label
                htmlFor="book-current-page"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Página atual
              </label>
              <input
                id="book-current-page"
                type="number"
                min={0}
                step={1}
                value={currentPage}
                onChange={(event) => setCurrentPage(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label
                htmlFor="book-started-at"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Início
              </label>
              <input
                id="book-started-at"
                type="date"
                required
                value={startedAt}
                onChange={(event) => {
                  if (event.target.value) {
                    setStartedAt(event.target.value);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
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
              className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
            >
              {submitting ? 'Salvando...' : 'Adicionar livro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
