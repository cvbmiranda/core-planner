import { useState, type FormEvent } from 'react';
import { Plus, Quote } from 'lucide-react';
import type {
  Book,
  BookQuote,
  CreateBookQuoteRequest,
  UpdateBookQuoteRequest,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

interface QuotesListProps {
  book: Book;
  quotes: BookQuote[];
  onCreateQuote: (payload: CreateBookQuoteRequest) => Promise<void>;
  onUpdateQuote: (quoteId: string, patch: UpdateBookQuoteRequest) => Promise<void>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
}

export function QuotesList({
  book,
  quotes,
  onCreateQuote,
  onUpdateQuote,
  onDeleteQuote,
}: QuotesListProps) {
  const [content, setContent] = useState('');
  const [pageNumber, setPageNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editPage, setEditPage] = useState('');

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmed = content.trim();
    if (!trimmed) {
      setError('Informe o texto da citação.');
      return;
    }

    const parsedPage = pageNumber.trim() ? Number(pageNumber) : null;
    if (
      parsedPage !== null &&
      (!Number.isInteger(parsedPage) || parsedPage <= 0 || parsedPage > book.total_pages)
    ) {
      setError(`Página deve estar entre 1 e ${book.total_pages}.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateQuote({
        book_id: book.id,
        content: trimmed,
        page_number: parsedPage,
      });
      setContent('');
      setPageNumber('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar citação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (event: FormEvent, quoteId: string) => {
    event.preventDefault();
    const trimmed = editContent.trim();
    if (!trimmed) return;

    const parsedPage = editPage.trim() ? Number(editPage) : null;
    if (
      parsedPage !== null &&
      (!Number.isInteger(parsedPage) || parsedPage <= 0 || parsedPage > book.total_pages)
    ) {
      setError(`Página deve estar entre 1 e ${book.total_pages}.`);
      return;
    }

    setError(null);
    try {
      await onUpdateQuote(quoteId, { content: trimmed, page_number: parsedPage });
      setEditingId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar citação.');
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
          >
            <Quote className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold tracking-tight">
              Citações — {book.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {quotes.length === 1 ? '1 trecho salvo' : `${quotes.length} trechos salvos`}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleCreate} className="mt-4 space-y-2.5">
        <textarea
          rows={2}
          required
          maxLength={1000}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Anote um trecho marcante do livro..."
          aria-label="Texto da citação"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="number"
            min={1}
            max={book.total_pages}
            step={1}
            value={pageNumber}
            onChange={(event) => setPageNumber(event.target.value)}
            placeholder="Página (opcional)"
            aria-label="Número da página da citação"
            className="w-40 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            {submitting ? 'Salvando...' : 'Salvar citação'}
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {quotes.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center dark:border-slate-800">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Nenhuma citação registrada para este livro ainda
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Salve passagens e aprendizados marcantes acima para revisitar quando quiser.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {quotes.map((quote) =>
            editingId === quote.id ? (
              <form
                key={quote.id}
                onSubmit={(event) => void handleSaveEdit(event, quote.id)}
                className="space-y-2 rounded-xl border border-violet-300 bg-violet-50/40 p-3 dark:border-violet-800 dark:bg-violet-950/30"
              >
                <textarea
                  rows={2}
                  required
                  value={editContent}
                  onChange={(event) => setEditContent(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="number"
                    min={1}
                    max={book.total_pages}
                    value={editPage}
                    onChange={(event) => setEditPage(event.target.value)}
                    placeholder="Página"
                    className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-md bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <EditableCard
                key={quote.id}
                title={`"${quote.content}"`}
                badge={quote.page_number ? `p. ${quote.page_number}` : undefined}
                onEdit={() => {
                  setEditingId(quote.id);
                  setEditContent(quote.content);
                  setEditPage(quote.page_number ? String(quote.page_number) : '');
                }}
                onDelete={() => void onDeleteQuote(quote.id)}
              />
            )
          )}
        </div>
      )}
    </section>
  );
}
