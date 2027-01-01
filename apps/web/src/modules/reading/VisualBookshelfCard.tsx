import { useState } from 'react';
import { BookOpen, Library } from 'lucide-react';
import type { Book, BookStatus } from '@core-planner/shared-types';

interface VisualBookshelfCardProps {
  books: Book[];
  selectedBookId: string | null;
  onSelectBook: (bookId: string) => void;
}

const SHELF_FILTERS: Array<{ id: 'all' | BookStatus; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'reading', label: 'Lendo' },
  { id: 'paused', label: 'Pausados' },
  { id: 'completed', label: 'Concluídos' },
];

export function VisualBookshelfCard({
  books,
  selectedBookId,
  onSelectBook,
}: VisualBookshelfCardProps) {
  const [filter, setFilter] = useState<'all' | BookStatus>('all');

  if (books.length === 0) return null;

  const visible =
    filter === 'all' ? books : books.filter((book) => book.status === filter);

  return (
    <section
      aria-label="Estante visual de capas"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Library
            className="h-4 w-4 text-violet-600 dark:text-violet-400"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Estante visual ({visible.length})
          </h2>
        </div>

        <div
          role="group"
          aria-label="Filtrar estante por status"
          className="flex flex-wrap gap-1"
        >
          {SHELF_FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-violet-600 text-white dark:bg-violet-500 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Nenhum livro nesta prateleira.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {visible.map((book) => {
            const pct =
              book.total_pages > 0
                ? Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
                : 0;
            const selected = book.id === selectedBookId;

            return (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book.id)}
                aria-pressed={selected}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                  selected
                    ? 'border-violet-500 ring-2 ring-violet-500/25 dark:border-violet-400'
                    : 'border-slate-200 hover:border-violet-300 dark:border-slate-800 dark:hover:border-violet-700'
                }`}
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-gradient-to-br from-violet-100 to-indigo-50 dark:from-violet-950/80 dark:to-slate-900">
                  {book.cover_url ? (
                    <img
                      src={book.cover_url}
                      alt={`Capa de ${book.title}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center p-3 text-center">
                      <BookOpen
                        className="h-6 w-6 text-violet-500 dark:text-violet-400"
                        strokeWidth={1.6}
                        aria-hidden="true"
                      />
                      <span className="mt-2 line-clamp-3 text-xs font-semibold text-violet-950 dark:text-violet-100">
                        {book.title}
                      </span>
                    </div>
                  )}
                  <span className="absolute right-1.5 bottom-1.5 rounded-md bg-slate-950/80 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
                    {pct}%
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between bg-white p-2 dark:bg-slate-900">
                  <p className="line-clamp-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {book.title}
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-violet-600 dark:bg-violet-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
