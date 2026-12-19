import { useState, type FormEvent } from 'react';
import type {
  Book,
  BookQuote,
  CreateBookQuoteRequest,
  UpdateBookQuoteRequest,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';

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
      <h2 className="text-base font-semibold tracking-tight">
        Citações — {book.title}
      </h2>

      <form onSubmit={handleCreate} className="mt-3 space-y-2.5">
        <textarea
          rows={2}
          required
          maxLength={1000}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Anote um trecho marcante do livro..."
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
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
            className="w-40 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500"
          >
            {submitting ? 'Salvando...' : '+ Salvar citação'}
          </button>
        </div>
      </form>

      {error && (
        <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </p>
      )}

      {quotes.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhuma citação registrada para este livro ainda.
        </p>
      ) : (
        <div className="mt-4 space-y-2">
          {quotes.map((quote) =>
            editingId === quote.id ? (
              <form
                key={quote.id}
                onSubmit={(event) => void handleSaveEdit(event, quote.id)}
                className="space-y-2 rounded-xl border border-indigo-300 bg-indigo-50/40 p-3 dark:border-indigo-800 dark:bg-indigo-950/30"
              >
                <textarea
                  rows={2}
                  required
                  value={editContent}
                  onChange={(event) => setEditContent(event.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="number"
                    min={1}
                    max={book.total_pages}
                    value={editPage}
                    onChange={(event) => setEditPage(event.target.value)}
                    placeholder="Página"
                    className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white dark:bg-indigo-500"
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
