import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, Check, ImagePlus, Loader2, Search, Trash2, X } from 'lucide-react';
import type {
  Book,
  BookCoverSearchResult,
  BookStatus,
  CreateBookRequest,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';
import { resizeImageFileToDataUrl } from '../../shared/utils/image';
import { searchBookCoversApi } from './reading.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface BookFormProps {
  token: string;
  initialBook?: Book | null;
  onClose: () => void;
  onSubmit: (payload: CreateBookRequest) => Promise<void>;
}

export function BookForm({ token, initialBook, onClose, onSubmit }: BookFormProps) {
  const isEditing = Boolean(initialBook);
  const [title, setTitle] = useState(initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialBook?.author ?? '');
  const [totalPages, setTotalPages] = useState(
    initialBook ? String(initialBook.total_pages) : ''
  );
  const [currentPage, setCurrentPage] = useState(
    initialBook ? String(initialBook.current_page) : '0'
  );
  const [status, setStatus] = useState<BookStatus>(initialBook?.status ?? 'reading');
  const [startedAt, setStartedAt] = useState<string>(
    initialBook?.started_at ?? getLocalTodayKey()
  );
  const [coverUrl, setCoverUrl] = useState<string | null>(initialBook?.cover_url ?? null);
  const [searchingCovers, setSearchingCovers] = useState(false);
  const [coverResults, setCoverResults] = useState<BookCoverSearchResult[]>([]);
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);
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

  const handleSearchCovers = async () => {
    const query = [title.trim(), author.trim()].filter(Boolean).join(' ');
    if (query.length < 2) {
      setSearchFeedback('Digite o título do livro antes de buscar a capa.');
      titleInputRef.current?.focus();
      return;
    }

    setSearchingCovers(true);
    setSearchFeedback(null);
    setError(null);
    try {
      const results = await searchBookCoversApi(token, query);
      setCoverResults(results);
      if (results.length === 0) {
        setSearchFeedback(
          'Nenhuma capa encontrada para esse título. Você pode enviar uma imagem manualmente.'
        );
      }
    } catch (err: unknown) {
      setSearchFeedback(
        err instanceof Error ? err.message : 'Não foi possível buscar capas agora.'
      );
    } finally {
      setSearchingCovers(false);
    }
  };

  const handleSelectCoverResult = (item: BookCoverSearchResult) => {
    setCoverUrl(item.cover_url);
    if (!title.trim() && item.title) {
      setTitle(item.title);
    }
    if (!author.trim() && item.author) {
      setAuthor(item.author);
    }
    if (!totalPages.trim() && item.total_pages) {
      setTotalPages(String(item.total_pages));
    }
  };

  const handleUploadCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
      setCoverUrl(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar imagem da capa.');
    }
  };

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
        cover_url: coverUrl,
        ...(isEditing ? { status } : {}),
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
      <div className="cp-section-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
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
                {isEditing ? 'Editar Livro' : 'Novo Livro'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEditing
                  ? 'Atualize título, autor, capa, status ou total de páginas.'
                  : 'Cadastre uma leitura para acompanhar progresso, ritmo e citações.'}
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

          {/* Busca automática de capa + upload manual */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Capa do livro (opcional)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={searchingCovers || submitting}
                  onClick={() => void handleSearchCovers()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-medium text-violet-700 transition-colors hover:bg-violet-100 disabled:opacity-50 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-300 dark:hover:bg-violet-500/25"
                >
                  {searchingCovers ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  {searchingCovers ? 'Buscando...' : 'Buscar capa'}
                </button>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                  <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Enviar foto</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(event) => void handleUploadCover(event)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {coverUrl && (
              <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                <img
                  src={coverUrl}
                  alt="Prévia da capa selecionada"
                  referrerPolicy="no-referrer"
                  className="h-16 w-11 shrink-0 rounded-md object-cover shadow-xs"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                    Capa selecionada
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Será exibida no card do livro e na sua biblioteca.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCoverUrl(null)}
                  aria-label="Remover capa"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Remover
                </button>
              </div>
            )}

            {searchFeedback && (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {searchFeedback}
              </p>
            )}

            {coverResults.length > 0 && (
              <div className="mt-2.5">
                <p className="mb-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Clique em uma capa para selecionar (também preenche autor e páginas se
                  estiverem vazios):
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {coverResults.map((item) => {
                    const selected = coverUrl === item.cover_url;
                    return (
                      <button
                        key={item.cover_url}
                        type="button"
                        onClick={() => handleSelectCoverResult(item)}
                        title={`${item.title}${item.author ? ` — ${item.author}` : ''}${item.total_pages ? ` (${item.total_pages} págs)` : ''}`}
                        className={`group relative overflow-hidden rounded-lg border p-1 text-left transition-all ${
                          selected
                            ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-500/30 dark:bg-violet-950/40'
                            : 'border-slate-200 bg-white hover:border-violet-300 dark:border-slate-700 dark:bg-slate-900'
                        }`}
                      >
                        <img
                          src={item.cover_url}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="aspect-[2/3] w-full rounded object-cover"
                        />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white shadow-xs">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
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
              <AppDatePicker
                id="book-started-at"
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

          {isEditing && (
            <div>
              <label
                htmlFor="book-status"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Status
              </label>
              <AppSelect
                id="book-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as BookStatus)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="reading">Lendo</option>
                <option value="paused">Pausado</option>
                <option value="completed">Concluído</option>
              </AppSelect>
            </div>
          )}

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
              {submitting
                ? 'Salvando...'
                : isEditing
                  ? 'Salvar alterações'
                  : 'Adicionar livro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
