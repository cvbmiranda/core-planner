import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Film, Gamepad2, ImagePlus, Plus, Star, Trash2, X } from 'lucide-react';
import type { MediaItem, MediaKind, MediaStatus } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { resizeImageFileToDataUrl } from '../../shared/utils/image';
import { ApiError } from '../habits/habits.api';
import {
  createMediaItemApi,
  deleteMediaItemApi,
  fetchMediaItems,
  updateMediaItemApi,
} from './media.api';

const STATUS_META: Record<MediaStatus, { label: string; badge: string }> = {
  backlog: {
    label: 'Na fila',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  in_progress: {
    label: 'Em andamento',
    badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  },
  completed: {
    label: 'Concluído',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  dropped: {
    label: 'Pausado',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
};

interface MediaLibraryPanelProps {
  token: string;
  kind: MediaKind;
  onUnauthorized: () => void;
}

export function MediaLibraryPanel({
  token,
  kind,
  onUnauthorized,
}: MediaLibraryPanelProps) {
  const isMovie = kind === 'movie';
  const cacheKey = `media:${kind}`;
  const initial = getCached<MediaItem[]>(cacheKey);

  const [items, setItems] = useState<MediaItem[]>(() => initial ?? []);
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [loading, setLoading] = useState<boolean>(() => initial === null);
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [status, setStatus] = useState<MediaStatus>('in_progress');
  const [progressCurrent, setProgressCurrent] = useState('0');
  const [progressTotal, setProgressTotal] = useState(isMovie ? '120' : '100');
  const [progressUnit, setProgressUnit] = useState(isMovie ? 'min' : '%');
  const [rating, setRating] = useState('');
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        e.preventDefault();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving, closeModal]);

  useEffect(() => {
    let cancelled = false;
    fetchMediaItems(token, kind)
      .then((loaded) => {
        if (cancelled) return;
        setCached(cacheKey, loaded);
        setItems(loaded);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar biblioteca.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, kind, cacheKey, onUnauthorized]);

  const handleCoverChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 260);
      setCoverImage(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao processar capa.');
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const trimmed = title.trim();
    if (!trimmed) return;

    setSaving(true);
    setError(null);
    try {
      const created = await createMediaItemApi(token, {
        kind,
        title: trimmed,
        subtitle: subtitle.trim() || null,
        status,
        progress_current: Math.max(0, Number(progressCurrent) || 0),
        progress_total: Math.max(1, Number(progressTotal) || (isMovie ? 120 : 100)),
        progress_unit: progressUnit.trim() || (isMovie ? 'min' : '%'),
        rating: rating ? Number(rating) : null,
        cover_image_url: coverImage,
        notes: notes.trim() || null,
      });
      setItems((prev) => [created, ...prev]);
      invalidateCachePrefix('media:');
      setTitle('');
      setSubtitle('');
      setProgressCurrent('0');
      setRating('');
      setCoverImage(null);
      setNotes('');
      closeModal();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar item.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStep = async (item: MediaItem) => {
    const step = item.progress_unit === 'min' ? 15 : 10;
    const nextCurrent = Math.min(item.progress_total, item.progress_current + step);
    setBusyIds((prev) => new Set(prev).add(item.id));
    try {
      const updated = await updateMediaItemApi(token, item.id, {
        progress_current: nextCurrent,
      });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      invalidateCachePrefix('media:');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar progresso.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleStatusChange = async (item: MediaItem, nextStatus: MediaStatus) => {
    setBusyIds((prev) => new Set(prev).add(item.id));
    try {
      const updated = await updateMediaItemApi(token, item.id, {
        status: nextStatus,
        ...(nextStatus === 'completed' ? { progress_current: item.progress_total } : {}),
      });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      invalidateCachePrefix('media:');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleDelete = async (itemId: string) => {
    setBusyIds((prev) => new Set(prev).add(itemId));
    try {
      await deleteMediaItemApi(token, itemId);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
      invalidateCachePrefix('media:');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao remover item.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
    }
  };

  const visibleItems = items.filter((item) =>
    statusFilter === 'all' ? true : item.status === statusFilter
  );

  const Icon = isMovie ? Film : Gamepad2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Filtrar status"
        >
          {(
            [
              ['all', 'Todos'],
              ['in_progress', 'Em andamento'],
              ['backlog', 'Na fila'],
              ['completed', 'Concluídos'],
              ['dropped', 'Pausados'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                statusFilter === key
                  ? 'bg-violet-600 text-white dark:bg-violet-500'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={(e) => {
            lastTriggerRef.current = e.currentTarget;
            setModalOpen(true);
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          {isMovie ? 'Novo filme' : 'Novo jogo / campanha'}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando {isMovie ? 'filmes' : 'jogos'}...
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <span
            aria-hidden="true"
            className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl ${MODULE_THEMES.reading.iconPill}`}
          >
            <Icon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {isMovie
              ? 'Nenhum filme cadastrado neste filtro'
              : 'Nenhum jogo ou campanha cadastrado neste filtro'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Adicione títulos com capa, progresso e avaliação para acompanhar sua fila.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((item) => {
            const busy = busyIds.has(item.id);
            const stMeta = STATUS_META[item.status];
            const stepLabel = item.progress_unit === 'min' ? '+15 min' : '+10';
            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder}`}
              >
                <div>
                  <div className="flex items-start gap-3">
                    {item.cover_image_url ? (
                      <img
                        src={item.cover_image_url}
                        alt={`Capa de ${item.title}`}
                        className="h-20 w-14 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`flex h-20 w-14 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h3>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(item.id)}
                          aria-label={`Excluir ${item.title}`}
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                      {item.subtitle && (
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.subtitle}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stMeta.badge}`}
                        >
                          {stMeta.label}
                        </span>
                        {item.rating !== null && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            <Star className="h-2.5 w-2.5 fill-current" />
                            {item.rating}/5
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <ProgressBar
                      completed={item.progress_current}
                      total={item.progress_total}
                      label={`Progresso (${item.progress_current}/${item.progress_total} ${item.progress_unit})`}
                      barClassName={MODULE_THEMES.reading.progressBar}
                    />
                  </div>

                  {item.notes && (
                    <p className="mt-2 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {item.notes}
                    </p>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <select
                    value={item.status}
                    disabled={busy}
                    aria-label={`Status de ${item.title}`}
                    onChange={(e) =>
                      void handleStatusChange(item, e.target.value as MediaStatus)
                    }
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="backlog">Na fila</option>
                    <option value="in_progress">Em andamento</option>
                    <option value="completed">Concluído</option>
                    <option value="dropped">Pausado</option>
                  </select>

                  {item.progress_current < item.progress_total && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickStep(item)}
                      className="rounded-md border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 disabled:opacity-50 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-300"
                    >
                      {stepLabel}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Accessible creation modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeModal();
          }}
        >
          <div className="cp-section-enter w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h2 id="media-modal-title" className="text-base font-semibold">
                {isMovie ? 'Adicionar filme' : 'Adicionar jogo / campanha'}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isMovie ? 'Título do filme' : 'Nome do jogo / campanha'}
                className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="text"
                maxLength={120}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={
                  isMovie ? 'Diretor ou ano (opcional)' : 'Plataforma / modo (opcional)'
                }
                className="min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={0}
                  value={progressCurrent}
                  onChange={(e) => setProgressCurrent(e.target.value)}
                  aria-label="Progresso atual"
                  placeholder="Atual"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={1}
                  value={progressTotal}
                  onChange={(e) => setProgressTotal(e.target.value)}
                  aria-label="Progresso total"
                  placeholder="Total"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="text"
                  maxLength={16}
                  value={progressUnit}
                  onChange={(e) => setProgressUnit(e.target.value)}
                  aria-label="Unidade"
                  placeholder="min / h / %"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MediaStatus)}
                  aria-label="Status inicial"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="backlog">Na fila</option>
                  <option value="in_progress">Em andamento</option>
                  <option value="completed">Concluído</option>
                  <option value="dropped">Pausado</option>
                </select>
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  aria-label="Nota opcional"
                  className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Sem nota</option>
                  <option value="5">5 / 5</option>
                  <option value="4">4 / 5</option>
                  <option value="3">3 / 5</option>
                  <option value="2">2 / 5</option>
                  <option value="1">1 / 5</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{coverImage ? 'Trocar capa' : 'Capa (opcional)'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleCoverChange(e)}
                    className="sr-only"
                  />
                </label>
                {coverImage && (
                  <img
                    src={coverImage}
                    alt="Prévia da capa"
                    className="h-10 w-8 rounded border border-slate-200 object-cover dark:border-slate-700"
                  />
                )}
              </div>

              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notas rápidas (opcional)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="min-h-10 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-10 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
