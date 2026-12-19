import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type {
  Book,
  BookQuote,
  CreateBookQuoteRequest,
  CreateBookRequest,
  UpdateBookQuoteRequest,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
  formatLocalDatePtBR,
  getLocalTodayKey,
  parseLocalDateKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { BookForm } from './BookForm';
import { QuotesList } from './QuotesList';
import {
  createBookApi,
  createBookQuoteApi,
  deleteBookApi,
  deleteBookQuoteApi,
  fetchBookQuotes,
  fetchBooks,
  updateBookApi,
  updateBookQuoteApi,
} from './reading.api';

interface ReadingPageProps {
  token: string;
  onUnauthorized: () => void;
}

const STATUS_LABELS: Record<Book['status'], string> = {
  reading: 'Lendo',
  completed: 'Concluído',
  paused: 'Pausado',
};

function computePaceStats(book: Book, customPaceInput: string, todayKey: string) {
  const remainingPages = Math.max(0, book.total_pages - book.current_page);
  const startDate = parseLocalDateKey(book.started_at);
  const todayDate = parseLocalDateKey(todayKey);
  const elapsedMs = todayDate.getTime() - startDate.getTime();
  const elapsedDays = Math.max(1, Math.floor(elapsedMs / 86_400_000) + 1);

  const avgPagesPerDay =
    book.current_page > 0 ? Number((book.current_page / elapsedDays).toFixed(1)) : 0;

  const parsedCustom = customPaceInput.trim() ? Number(customPaceInput) : null;
  const effectivePace =
    parsedCustom !== null && Number.isFinite(parsedCustom) && parsedCustom > 0
      ? parsedCustom
      : avgPagesPerDay;

  if (remainingPages === 0) {
    return {
      remainingPages,
      avgPagesPerDay,
      daysRemaining: 0,
      estimatedFinishDate: null as string | null,
      statusMessage: 'Leitura concluída!',
    };
  }

  if (effectivePace <= 0) {
    return {
      remainingPages,
      avgPagesPerDay,
      daysRemaining: null as number | null,
      estimatedFinishDate: null as string | null,
      statusMessage:
        'Atualize a página atual ou informe uma meta de páginas/dia para calcular a previsão.',
    };
  }

  const daysRemaining = Math.ceil(remainingPages / effectivePace);
  const estimatedFinishDate = addLocalDays(todayKey, daysRemaining);

  return {
    remainingPages,
    avgPagesPerDay,
    daysRemaining,
    estimatedFinishDate,
    statusMessage: null as string | null,
  };
}

export function ReadingPage({ token, onUnauthorized }: ReadingPageProps) {
  const todayKey = getLocalTodayKey();
  const initialBooks = getCached<Book[]>('reading:books');
  const [books, setBooks] = useState<Book[]>(() => initialBooks ?? []);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(
    () => initialBooks?.[0]?.id ?? null
  );
  const [quotes, setQuotes] = useState<BookQuote[]>(() => {
    const firstId = initialBooks?.[0]?.id;
    return firstId ? (getCached<BookQuote[]>(`reading:quotes:${firstId}`) ?? []) : [];
  });
  const [pageInput, setPageInput] = useState<string>(() =>
    initialBooks?.[0] ? String(initialBooks[0].current_page) : '0'
  );
  const [customPace, setCustomPace] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(() => initialBooks === null);
  const [savingPage, setSavingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;

    fetchBooks(token)
      .then((loaded) => {
        if (cancelled) return;
        setError(null);
        setCached('reading:books', loaded);
        setBooks(loaded);
        setSelectedBookId((prev) => {
          const nextId =
            prev && loaded.some((b) => b.id === prev) ? prev : (loaded[0]?.id ?? null);
          const nextBook = loaded.find((b) => b.id === nextId);
          if (nextBook) {
            setPageInput(String(nextBook.current_page));
          }
          return nextId;
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar os livros.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  const selectedBook = books.find((b) => b.id === selectedBookId) ?? null;
  const activeBookId = selectedBook?.id ?? null;

  useEffect(() => {
    if (!activeBookId) {
      return;
    }

    let cancelled = false;
    fetchBookQuotes(token, activeBookId)
      .then((loadedQuotes) => {
        if (!cancelled) {
          setCached(`reading:quotes:${activeBookId}`, loadedQuotes);
          setQuotes(loadedQuotes);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar as citações.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, activeBookId, handleApiError]);

  const handleCreateBook = async (payload: CreateBookRequest) => {
    const created = await createBookApi(token, payload);
    setBooks((prev) => [created, ...prev]);
    setSelectedBookId(created.id);
    invalidateCachePrefix('reading:');
    invalidateCachePrefix('dashboard:');
  };

  const handleUpdatePage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedBook) return;

    const nextPage = Number(pageInput);
    if (
      !Number.isInteger(nextPage) ||
      nextPage < 0 ||
      nextPage > selectedBook.total_pages
    ) {
      setError(`Informe uma página entre 0 e ${selectedBook.total_pages}.`);
      return;
    }

    setSavingPage(true);
    setError(null);
    try {
      const updated = await updateBookApi(token, selectedBook.id, {
        current_page: nextPage,
      });
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      invalidateCachePrefix('reading:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar página atual.');
    } finally {
      setSavingPage(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setError(null);
    try {
      await deleteBookApi(token, bookId);
      setBooks((prev) => {
        const next = prev.filter((b) => b.id !== bookId);
        if (selectedBookId === bookId) {
          setSelectedBookId(next[0]?.id ?? null);
        }
        return next;
      });
      invalidateCachePrefix('reading:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir livro.');
    }
  };

  const handleCreateQuote = async (payload: CreateBookQuoteRequest) => {
    const created = await createBookQuoteApi(token, payload);
    setQuotes((prev) => [created, ...prev]);
    invalidateCachePrefix('reading:quotes:');
  };

  const handleUpdateQuote = async (quoteId: string, patch: UpdateBookQuoteRequest) => {
    const updated = await updateBookQuoteApi(token, quoteId, patch);
    setQuotes((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    invalidateCachePrefix('reading:quotes:');
  };

  const handleDeleteQuote = async (quoteId: string) => {
    await deleteBookQuoteApi(token, quoteId);
    setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
    invalidateCachePrefix('reading:quotes:');
  };

  const paceStats = selectedBook
    ? computePaceStats(selectedBook, customPace, todayKey)
    : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Leitura</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Acompanhe o livro atual, ritmo de leitura, previsão de término e citações.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando biblioteca...
        </div>
      ) : (
        <>
          {selectedBook && paceStats && (
            <section
              className={`space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.reading.badge}`}
                  >
                    {STATUS_LABELS[selectedBook.status]}
                  </span>
                  <h2 className="mt-2 truncate text-lg font-semibold tracking-tight">
                    {selectedBook.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedBook.author} • Início em{' '}
                    {formatLocalDatePtBR(selectedBook.started_at)}
                  </p>
                </div>

                <form
                  onSubmit={handleUpdatePage}
                  className="flex shrink-0 items-center gap-2"
                >
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Página:
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={selectedBook.total_pages}
                    step={1}
                    value={pageInput}
                    onChange={(event) => setPageInput(event.target.value)}
                    className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={savingPage}
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500"
                  >
                    {savingPage ? '...' : 'Atualizar'}
                  </button>
                </form>
              </div>

              <ProgressBar
                completed={selectedBook.current_page}
                total={selectedBook.total_pages}
                label="Progresso de leitura (páginas)"
                barClassName={MODULE_THEMES.reading.progressBar}
              />

              {/* Calculadora de ritmo e previsão */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Ritmo e Previsão de Término
                  </h3>
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span>Meta (pág/dia):</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={customPace}
                      onChange={(event) => setCustomPace(event.target.value)}
                      placeholder={
                        paceStats.avgPagesPerDay > 0
                          ? String(paceStats.avgPagesPerDay)
                          : 'ex.: 20'
                      }
                      className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                    />
                  </label>
                </div>

                {paceStats.statusMessage ? (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    {paceStats.statusMessage}
                  </p>
                ) : (
                  <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Ritmo médio</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                        {paceStats.avgPagesPerDay} pág/dia
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Restantes</dt>
                      <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                        {paceStats.remainingPages} págs (~{paceStats.daysRemaining} dias)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">
                        Previsão de término
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-violet-600 dark:text-violet-400">
                        {paceStats.estimatedFinishDate
                          ? formatLocalDatePtBR(paceStats.estimatedFinishDate)
                          : '—'}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </section>
          )}

          {selectedBook && (
            <QuotesList
              book={selectedBook}
              quotes={quotes}
              onCreateQuote={handleCreateQuote}
              onUpdateQuote={handleUpdateQuote}
              onDeleteQuote={handleDeleteQuote}
            />
          )}

          <BookForm onSubmit={handleCreateBook} />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold tracking-tight">Meus Livros</h2>
            {books.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Nenhum livro cadastrado ainda.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {books.map((book) => (
                  <EditableCard
                    key={book.id}
                    title={book.title}
                    subtitle={book.author}
                    badge={STATUS_LABELS[book.status]}
                    value={`${book.current_page}/${book.total_pages} págs`}
                    onEdit={() => {
                      setSelectedBookId(book.id);
                      setPageInput(String(book.current_page));
                      const cachedQuotes = getCached<BookQuote[]>(
                        `reading:quotes:${book.id}`
                      );
                      if (cachedQuotes) {
                        setQuotes(cachedQuotes);
                      }
                    }}
                    onDelete={() => void handleDeleteBook(book.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
