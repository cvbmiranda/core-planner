import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookMarked,
  BookOpen,
  CalendarClock,
  Film,
  Gamepad2,
  Gauge,
  Library,
  Pencil,
  Plus,
} from 'lucide-react';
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
import { MediaLibraryPanel } from '../media/MediaLibraryPanel';
import { BookForm } from './BookForm';
import { QuotesList } from './QuotesList';
import { ReadingTimerCard } from './ReadingTimerCard';
import { VisualBookshelfCard } from './VisualBookshelfCard';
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
  const effectiveWindowDays = Math.min(7, elapsedDays);

  const avgPagesPerDay =
    book.current_page > 0
      ? Number((book.current_page / effectiveWindowDays).toFixed(1))
      : 0;

  const parsedCustom = customPaceInput.trim() ? Number(customPaceInput) : null;
  const hasCustomPace =
    parsedCustom !== null && Number.isFinite(parsedCustom) && parsedCustom > 0;
  const effectivePace = hasCustomPace ? parsedCustom : avgPagesPerDay;

  if (remainingPages === 0) {
    return {
      remainingPages,
      avgPagesPerDay,
      daysRemaining: 0,
      estimatedFinishDate: null as string | null,
      statusMessage: 'Leitura concluída!',
    };
  }

  if (!hasCustomPace && elapsedDays < 3) {
    return {
      remainingPages,
      avgPagesPerDay,
      daysRemaining: null as number | null,
      estimatedFinishDate: null as string | null,
      statusMessage:
        'A previsão de término aparece após 3 dias de leitura (média de 7 dias), ou informe uma meta de páginas/dia acima.',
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
  const [mediaSubTab, setMediaSubTab] = useState<'books' | 'movies' | 'games'>('books');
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
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  // Accessible book composer modal state (create or edit) + focus restoration
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openComposer = (triggerElement: HTMLButtonElement | null) => {
    lastTriggerRef.current = triggerElement;
    setEditingBook(null);
    setComposerOpen(true);
  };

  const openEditBook = (book: Book, triggerElement: HTMLButtonElement | null) => {
    lastTriggerRef.current = triggerElement;
    setEditingBook(book);
    setComposerOpen(true);
  };

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    setEditingBook(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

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

  const handleSaveBook = async (payload: CreateBookRequest) => {
    if (editingBook) {
      const updated = await updateBookApi(token, editingBook.id, payload);
      setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      if (selectedBookId === updated.id) {
        setPageInput(String(updated.current_page));
      }
      invalidateCachePrefix('reading:');
      invalidateCachePrefix('dashboard:');
      return;
    }
    const created = await createBookApi(token, payload);
    setBooks((prev) => [created, ...prev]);
    setSelectedBookId(created.id);
    setPageInput(String(created.current_page));
    setQuotes([]);
    invalidateCachePrefix('reading:');
    invalidateCachePrefix('dashboard:');
  };

  const handleUpdatePage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedBook || savingPage) return;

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
          const fallback = next[0] ?? null;
          setSelectedBookId(fallback?.id ?? null);
          setPageInput(fallback ? String(fallback.current_page) : '0');
          if (!fallback) {
            setQuotes([]);
          }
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
  const ReadingIcon = MODULE_THEMES.reading.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.reading.iconPill}`}
          >
            <ReadingIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Mídia &amp; Lazer</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Acompanhe livros, filmes, séries e jogos/campanhas com progresso e
              avaliação.
            </p>
          </div>
        </div>

        {mediaSubTab === 'books' && (
          <button
            type="button"
            onClick={(event) => openComposer(event.currentTarget)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 dark:bg-violet-500 dark:hover:bg-violet-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Novo livro
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Sub-abas de Leitura e Mídia"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            ['books', 'Livros', BookOpen],
            ['movies', 'Filmes & Séries', Film],
            ['games', 'Jogos / Campanhas', Gamepad2],
          ] as const
        ).map(([key, label, TabIcon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mediaSubTab === key}
            onClick={() => setMediaSubTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              mediaSubTab === key
                ? 'bg-violet-600 text-white dark:bg-violet-500'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <TabIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>

      {mediaSubTab === 'books' && (
        <>
          <ReadingTimerCard bookTitle={selectedBook?.title ?? null} />
          <VisualBookshelfCard
            books={books}
            selectedBookId={selectedBookId}
            onSelectBook={setSelectedBookId}
          />
        </>
      )}

      {mediaSubTab === 'movies' ? (
        <MediaLibraryPanel
          key="movies-series"
          token={token}
          kind="movie"
          allowSeriesSplit
          onUnauthorized={onUnauthorized}
        />
      ) : mediaSubTab === 'games' ? (
        <MediaLibraryPanel
          key="game"
          token={token}
          kind="game"
          onUnauthorized={onUnauthorized}
        />
      ) : (
        <>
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
          ) : books.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <span
                aria-hidden="true"
                className={`flex h-12 w-12 items-center justify-center rounded-xl ${MODULE_THEMES.reading.iconPill}`}
              >
                <BookOpen className="h-6 w-6" strokeWidth={1.75} />
              </span>
              <h2 className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-100">
                Nenhum livro na sua biblioteca ainda
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Adicione sua leitura atual para acompanhar páginas lidas, ritmo diário,
                previsão de término e salvar citações marcantes.
              </p>
              <button
                type="button"
                onClick={(event) => openComposer(event.currentTarget)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 dark:bg-violet-500 dark:hover:bg-violet-400"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Novo livro
              </button>
            </div>
          ) : (
            <>
              {selectedBook && paceStats && (
                <section
                  className={`space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder}`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {selectedBook.cover_url && !failedCovers[selectedBook.cover_url] ? (
                        <img
                          src={selectedBook.cover_url}
                          alt={`Capa de ${selectedBook.title}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedCovers((prev) => ({
                              ...prev,
                              [selectedBook.cover_url!]: true,
                            }))
                          }
                          className="h-24 w-16 shrink-0 rounded-xl object-cover shadow-md ring-1 ring-slate-900/10 dark:ring-white/10"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`flex h-24 w-16 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.reading.iconPill}`}
                        >
                          <BookOpen className="h-6 w-6" strokeWidth={1.75} />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.reading.badge}`}
                          >
                            {STATUS_LABELS[selectedBook.status]}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Início em {formatLocalDatePtBR(selectedBook.started_at)}
                          </span>
                          <button
                            type="button"
                            onClick={(event) =>
                              openEditBook(selectedBook, event.currentTarget)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil className="h-3 w-3" strokeWidth={1.75} />
                            Editar
                          </button>
                        </div>
                        <h2 className="mt-2 truncate text-lg font-semibold tracking-tight">
                          {selectedBook.title}
                        </h2>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {selectedBook.author}
                        </p>
                      </div>
                    </div>

                    <form
                      onSubmit={handleUpdatePage}
                      className="flex flex-wrap items-center gap-2 sm:shrink-0"
                    >
                      <label
                        htmlFor="reading-current-page"
                        className="text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Página:
                      </label>
                      <input
                        id="reading-current-page"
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
                        className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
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
                      <div className="flex items-center gap-2">
                        <Gauge
                          className="h-4 w-4 text-violet-600 dark:text-violet-400"
                          strokeWidth={1.75}
                        />
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                          Ritmo e Previsão de Término
                        </h3>
                      </div>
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
                          className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    </div>

                    {paceStats.statusMessage ? (
                      <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {paceStats.statusMessage}
                      </p>
                    ) : (
                      <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
                        <div className="rounded-lg border border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                          <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <Gauge className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Ritmo médio
                          </dt>
                          <dd className="mt-1 text-sm font-semibold tabular-nums">
                            {paceStats.avgPagesPerDay} pág/dia
                          </dd>
                        </div>
                        <div className="rounded-lg border border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                          <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <BookMarked className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Restantes
                          </dt>
                          <dd className="mt-1 text-sm font-semibold tabular-nums">
                            {paceStats.remainingPages} págs (~{paceStats.daysRemaining}{' '}
                            dias)
                          </dd>
                        </div>
                        <div className="rounded-lg border border-slate-200/70 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                          <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
                            Previsão de término
                          </dt>
                          <dd className="mt-1 text-sm font-semibold text-violet-600 dark:text-violet-400">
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

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
                  >
                    <Library className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">
                      Meus Livros
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {books.length === 1
                        ? '1 livro cadastrado'
                        : `${books.length} livros cadastrados`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {books.map((book) => {
                    const isSelected = book.id === selectedBookId;
                    const hasCover =
                      Boolean(book.cover_url) && !failedCovers[book.cover_url!];
                    return (
                      <div
                        key={book.id}
                        className={`flex items-center gap-2.5 rounded-xl ${
                          isSelected
                            ? 'ring-1 ring-violet-400/70 dark:ring-violet-600/70'
                            : ''
                        }`}
                      >
                        {hasCover && (
                          <img
                            src={book.cover_url!}
                            alt={`Capa de ${book.title}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedCovers((prev) => ({
                                ...prev,
                                [book.cover_url!]: true,
                              }))
                            }
                            className="ml-2 h-12 w-8 shrink-0 rounded-md object-cover shadow-xs"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <EditableCard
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
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {composerOpen && (
            <BookForm
              token={token}
              initialBook={editingBook}
              onClose={closeComposer}
              onSubmit={handleSaveBook}
            />
          )}
        </>
      )}
    </div>
  );
}
