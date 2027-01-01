import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  Film,
  Gamepad2,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  MediaCoverSearchResult,
  MediaItem,
  MediaKind,
  MediaStatus,
} from '@core-planner/shared-types';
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
  searchMediaCoversApi,
  updateMediaItemApi,
} from './media.api';
import { AppSelect } from '../../shared/components/AppSelect';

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

const KIND_DEFAULTS: Record<
  MediaKind,
  {
    singular: string;
    plural: string;
    addLabel: string;
    modalTitle: string;
    titlePlaceholder: string;
    subtitlePlaceholder: string;
    defaultTotal: string;
    defaultUnit: string;
    emptyTitle: string;
  }
> = {
  movie: {
    singular: 'filme',
    plural: 'filmes',
    addLabel: 'Novo filme',
    modalTitle: 'Adicionar filme',
    titlePlaceholder: 'Ex.: Interestelar',
    subtitlePlaceholder: 'Diretor ou ano (opcional)',
    defaultTotal: '120',
    defaultUnit: 'min',
    emptyTitle: 'Nenhum filme cadastrado neste filtro',
  },
  series: {
    singular: 'série',
    plural: 'séries',
    addLabel: 'Nova série',
    modalTitle: 'Adicionar série',
    titlePlaceholder: 'Ex.: Severance',
    subtitlePlaceholder: 'Ano, gênero ou streaming (opcional)',
    defaultTotal: '10',
    defaultUnit: 'ep',
    emptyTitle: 'Nenhuma série cadastrada neste filtro',
  },
  game: {
    singular: 'jogo',
    plural: 'jogos',
    addLabel: 'Novo jogo / campanha',
    modalTitle: 'Adicionar jogo / campanha',
    titlePlaceholder: 'Ex.: Hollow Knight',
    subtitlePlaceholder: 'Plataforma / modo (opcional)',
    defaultTotal: '100',
    defaultUnit: '%',
    emptyTitle: 'Nenhum jogo ou campanha cadastrado neste filtro',
  },
};

interface MediaLibraryPanelProps {
  token: string;
  kind: MediaKind;
  allowSeriesSplit?: boolean;
  onUnauthorized: () => void;
}

export function MediaLibraryPanel({
  token,
  kind,
  allowSeriesSplit = false,
  onUnauthorized,
}: MediaLibraryPanelProps) {
  const [activeKind, setActiveKind] = useState<MediaKind>(kind);
  const meta = KIND_DEFAULTS[activeKind];
  const cacheKey = `media:${activeKind}`;

  const [items, setItems] = useState<MediaItem[]>(
    () => getCached<MediaItem[]>(cacheKey) ?? []
  );
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [loading, setLoading] = useState<boolean>(
    () => getCached<MediaItem[]>(cacheKey) === null
  );
  const [error, setError] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  // Modal state (create or edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [status, setStatus] = useState<MediaStatus>('in_progress');
  const [progressCurrent, setProgressCurrent] = useState('0');
  const [progressTotal, setProgressTotal] = useState(meta.defaultTotal);
  const [progressUnit, setProgressUnit] = useState(meta.defaultUnit);
  const [seasonNumber, setSeasonNumber] = useState('1');
  const [episodeMinutes, setEpisodeMinutes] = useState('');
  const [rating, setRating] = useState('');
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Online cover search state
  const [searchingCovers, setSearchingCovers] = useState(false);
  const [coverResults, setCoverResults] = useState<MediaCoverSearchResult[]>([]);
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);

  const resetModalFields = (targetKind: MediaKind) => {
    const defaults = KIND_DEFAULTS[targetKind];
    setTitle('');
    setSubtitle('');
    setStatus('in_progress');
    setProgressCurrent('0');
    setProgressTotal(defaults.defaultTotal);
    setProgressUnit(defaults.defaultUnit);
    setSeasonNumber('1');
    setEpisodeMinutes('');
    setRating('');
    setCoverImage(null);
    setNotes('');
    setCoverResults([]);
    setSearchFeedback(null);
  };

  const handleSwitchKind = (nextKind: MediaKind) => {
    if (nextKind === activeKind) return;
    setActiveKind(nextKind);
    setStatusFilter('all');
    const cached = getCached<MediaItem[]>(`media:${nextKind}`);
    setItems(cached ?? []);
    setLoading(cached === null);
    resetModalFields(nextKind);
  };

  const openModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingItem(null);
    resetModalFields(activeKind);
    setModalOpen(true);
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const openEditModal = (item: MediaItem, trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setEditingItem(item);
    setTitle(item.title);
    setSubtitle(item.subtitle ?? '');
    setStatus(item.status);
    setProgressCurrent(String(item.progress_current));
    setProgressTotal(String(item.progress_total));
    setProgressUnit(item.progress_unit);
    setSeasonNumber(item.season_number !== null ? String(item.season_number) : '1');
    setEpisodeMinutes(item.episode_minutes !== null ? String(item.episode_minutes) : '');
    setRating(item.rating !== null ? String(item.rating) : '');
    setCoverImage(item.cover_image_url);
    setNotes(item.notes ?? '');
    setCoverResults([]);
    setSearchFeedback(null);
    setModalOpen(true);
    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
  };

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingItem(null);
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
    fetchMediaItems(token, activeKind)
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
  }, [token, activeKind, cacheKey, onUnauthorized]);

  const handleSearchCovers = async () => {
    const query = title.trim();
    if (query.length < 2) {
      setSearchFeedback(`Digite o nome (${meta.singular}) antes de buscar a capa.`);
      titleInputRef.current?.focus();
      return;
    }

    setSearchingCovers(true);
    setSearchFeedback(null);
    setError(null);
    try {
      const results = await searchMediaCoversApi(token, activeKind, query);
      setCoverResults(results);
      if (results.length === 0) {
        setSearchFeedback(
          'Nenhuma capa encontrada para esse título. Você pode enviar uma foto manualmente.'
        );
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setSearchFeedback(
        err instanceof Error ? err.message : 'Não foi possível buscar capas agora.'
      );
    } finally {
      setSearchingCovers(false);
    }
  };

  const handleSelectCoverResult = (item: MediaCoverSearchResult) => {
    setCoverImage(item.cover_url);
    if (!title.trim() && item.title) {
      setTitle(item.title);
    }
    if (!subtitle.trim() && item.subtitle) {
      setSubtitle(item.subtitle);
    }
    if (item.progress_total && progressTotal === meta.defaultTotal) {
      setProgressTotal(String(item.progress_total));
    }
    if (item.progress_unit && progressUnit === meta.defaultUnit) {
      setProgressUnit(item.progress_unit);
    }
  };

  const handleCoverChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360);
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
      const currentVal = Math.max(0, Number(progressCurrent) || 0);
      const totalVal = Math.max(1, Number(progressTotal) || Number(meta.defaultTotal));
      const parsedSeason =
        activeKind === 'series' && seasonNumber.trim()
          ? Math.max(1, Math.trunc(Number(seasonNumber)))
          : null;
      const parsedEpMinutes =
        activeKind === 'series' && episodeMinutes.trim()
          ? Math.max(0, Math.trunc(Number(episodeMinutes)))
          : null;

      const payload = {
        title: trimmed,
        subtitle: subtitle.trim() || null,
        status,
        progress_current: currentVal,
        progress_total: totalVal,
        progress_unit:
          activeKind === 'movie'
            ? 'min'
            : activeKind === 'series'
              ? 'ep'
              : progressUnit.trim() || meta.defaultUnit,
        season_number: parsedSeason,
        episode_number: activeKind === 'series' ? currentVal : null,
        episode_minutes: parsedEpMinutes,
        rating: rating ? Number(rating) : null,
        cover_image_url: coverImage,
        notes: notes.trim() || null,
      };

      if (editingItem) {
        const updated = await updateMediaItemApi(token, editingItem.id, payload);
        setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      } else {
        const created = await createMediaItemApi(token, {
          kind: activeKind,
          ...payload,
        });
        setItems((prev) => [created, ...prev]);
      }
      invalidateCachePrefix('media:');
      resetModalFields(activeKind);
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
    const step = item.progress_unit === 'min' ? 15 : item.progress_unit === 'ep' ? 1 : 10;
    const nextCurrent = Math.min(item.progress_total, item.progress_current + step);
    setBusyIds((prev) => new Set(prev).add(item.id));
    try {
      const updated = await updateMediaItemApi(token, item.id, {
        progress_current: nextCurrent,
        ...(item.kind === 'series'
          ? { episode_number: nextCurrent, episode_minutes: 0 }
          : {}),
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

  const Icon = activeKind === 'movie' ? Film : activeKind === 'series' ? Tv : Gamepad2;
  const isLandscapeCover = activeKind === 'game';

  return (
    <div className="space-y-4">
      {/* Divisão explícita Filmes | Séries */}
      {allowSeriesSplit && (
        <div
          role="tablist"
          aria-label="Alternar entre Filmes e Séries"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          {(
            [
              ['movie', 'Filmes', Film],
              ['series', 'Séries', Tv],
            ] as const
          ).map(([key, label, SubIcon]) => {
            const active = activeKind === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchKind(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-white text-violet-700 shadow-xs dark:bg-slate-800 dark:text-violet-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <SubIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                {label}
              </button>
            );
          })}
        </div>
      )}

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
          onClick={(e) => openModal(e.currentTarget)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          {meta.addLabel}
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
          Carregando {meta.plural}...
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
            {meta.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Adicione títulos com busca automática de capa, progresso e avaliação.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((item) => {
            const busy = busyIds.has(item.id);
            const stMeta = STATUS_META[item.status];
            const stepLabel =
              item.progress_unit === 'min'
                ? '+15 min'
                : item.progress_unit === 'ep'
                  ? '+1 ep'
                  : '+10';
            const showCover =
              Boolean(item.cover_image_url) && !failedCovers[item.cover_image_url!];
            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder}`}
              >
                <div>
                  <div className="flex items-start gap-3">
                    {showCover ? (
                      <img
                        src={item.cover_image_url!}
                        alt={`Capa de ${item.title}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedCovers((prev) => ({
                            ...prev,
                            [item.cover_image_url!]: true,
                          }))
                        }
                        className={`shrink-0 rounded-lg border border-slate-200 object-cover shadow-xs dark:border-slate-700 ${
                          isLandscapeCover ? 'h-16 w-28' : 'h-24 w-16'
                        }`}
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`flex shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill} ${
                          isLandscapeCover ? 'h-16 w-28' : 'h-24 w-16'
                        }`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </h3>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => openEditModal(item, e.currentTarget)}
                            aria-label={`Editar ${item.title}`}
                            title="Editar"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(item.id)}
                            aria-label={`Excluir ${item.title}`}
                            title="Excluir"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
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
                        {item.kind === 'series' &&
                          (item.season_number !== null ||
                            item.episode_number !== null) && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {item.season_number ? `T${item.season_number}` : ''}
                              {item.season_number && item.episode_number !== null
                                ? ' · '
                                : ''}
                              {item.episode_number !== null
                                ? `Ep ${item.episode_number}`
                                : ''}
                              {item.episode_minutes !== null && item.episode_minutes > 0
                                ? ` · ${item.episode_minutes} min`
                                : ''}
                            </span>
                          )}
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
                  <AppSelect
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
                  </AppSelect>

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

      {/* Accessible creation modal with automatic cover search */}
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
          <div className="cp-section-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <h2 id="media-modal-title" className="text-base font-semibold">
                  {editingItem ? `Editar ${meta.singular}` : meta.modalTitle}
                </h2>
              </div>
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

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="media-title"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {activeKind === 'movie'
                    ? 'Título do filme'
                    : activeKind === 'series'
                      ? 'Título da série'
                      : 'Nome do jogo / campanha'}
                </label>
                <input
                  id="media-title"
                  ref={titleInputRef}
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={meta.titlePlaceholder}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="media-subtitle"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  {activeKind === 'movie'
                    ? 'Diretor / Ano (opcional)'
                    : activeKind === 'series'
                      ? 'Ano, gênero ou streaming (opcional)'
                      : 'Plataforma / modo (opcional)'}
                </label>
                <input
                  id="media-subtitle"
                  type="text"
                  maxLength={120}
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder={meta.subtitlePlaceholder}
                  className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {/* Busca automática de capa + upload manual */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Capa (opcional)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={searchingCovers || saving}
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
                        onChange={(e) => void handleCoverChange(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                {coverImage && (
                  <div className="mt-2.5 flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                    <img
                      src={coverImage}
                      alt="Prévia da capa selecionada"
                      referrerPolicy="no-referrer"
                      className={`shrink-0 rounded-md object-cover shadow-xs ${
                        isLandscapeCover ? 'h-12 w-22' : 'h-16 w-11'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                        Capa selecionada
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Será exibida no card deste item.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCoverImage(null)}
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
                      Clique em uma capa para selecionar:
                    </p>
                    <div
                      className={`grid gap-2 ${
                        isLandscapeCover
                          ? 'grid-cols-2 sm:grid-cols-3'
                          : 'grid-cols-3 sm:grid-cols-6'
                      }`}
                    >
                      {coverResults.map((item) => {
                        const selected = coverImage === item.cover_url;
                        return (
                          <button
                            key={item.cover_url}
                            type="button"
                            onClick={() => handleSelectCoverResult(item)}
                            title={`${item.title}${item.subtitle ? ` — ${item.subtitle}` : ''}`}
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
                              className={`w-full rounded object-cover ${
                                isLandscapeCover ? 'aspect-[460/215]' : 'aspect-[2/3]'
                              }`}
                            />
                            {isLandscapeCover && (
                              <p className="mt-1 truncate text-[10px] font-medium text-slate-700 dark:text-slate-200">
                                {item.title}
                              </p>
                            )}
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

              {activeKind === 'series' ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="media-season"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Temporada
                    </label>
                    <input
                      id="media-season"
                      type="number"
                      min={1}
                      max={100}
                      value={seasonNumber}
                      onChange={(e) => setSeasonNumber(e.target.value)}
                      placeholder="1"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-ep-current"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Episódio atual
                    </label>
                    <input
                      id="media-ep-current"
                      type="number"
                      min={0}
                      value={progressCurrent}
                      onChange={(e) => setProgressCurrent(e.target.value)}
                      placeholder="0"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-ep-total"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Total de eps
                    </label>
                    <input
                      id="media-ep-total"
                      type="number"
                      min={1}
                      value={progressTotal}
                      onChange={(e) => setProgressTotal(e.target.value)}
                      placeholder="10"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-ep-minutes"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Minutagem (min)
                    </label>
                    <input
                      id="media-ep-minutes"
                      type="number"
                      min={0}
                      max={600}
                      value={episodeMinutes}
                      onChange={(e) => setEpisodeMinutes(e.target.value)}
                      placeholder="Ex.: 22"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              ) : activeKind === 'movie' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="media-movie-current"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Assistido (min)
                    </label>
                    <input
                      id="media-movie-current"
                      type="number"
                      min={0}
                      value={progressCurrent}
                      onChange={(e) => setProgressCurrent(e.target.value)}
                      placeholder="0"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-movie-total"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Duração total (min)
                    </label>
                    <input
                      id="media-movie-total"
                      type="number"
                      min={1}
                      value={progressTotal}
                      onChange={(e) => setProgressTotal(e.target.value)}
                      placeholder="120"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor="media-game-current"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Progresso atual
                    </label>
                    <input
                      id="media-game-current"
                      type="number"
                      min={0}
                      value={progressCurrent}
                      onChange={(e) => setProgressCurrent(e.target.value)}
                      placeholder="0"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-game-total"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Meta total
                    </label>
                    <input
                      id="media-game-total"
                      type="number"
                      min={1}
                      value={progressTotal}
                      onChange={(e) => setProgressTotal(e.target.value)}
                      placeholder="100"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-game-unit"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Unidade
                    </label>
                    <input
                      id="media-game-unit"
                      type="text"
                      maxLength={16}
                      value={progressUnit}
                      onChange={(e) => setProgressUnit(e.target.value)}
                      placeholder="% / h / fases"
                      className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="media-status"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Status
                  </label>
                  <AppSelect
                    id="media-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MediaStatus)}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="backlog">Na fila</option>
                    <option value="in_progress">Em andamento</option>
                    <option value="completed">Concluído</option>
                    <option value="dropped">Pausado</option>
                  </AppSelect>
                </div>
                <div>
                  <label
                    htmlFor="media-rating"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Avaliação
                  </label>
                  <AppSelect
                    id="media-rating"
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Sem nota</option>
                    <option value="5">5 / 5</option>
                    <option value="4">4 / 5</option>
                    <option value="3">3 / 5</option>
                    <option value="2">2 / 5</option>
                    <option value="1">1 / 5</option>
                  </AppSelect>
                </div>
              </div>

              <div>
                <label
                  htmlFor="media-notes"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Notas rápidas (opcional)
                </label>
                <textarea
                  id="media-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Impressões, onde parou ou recomendação"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-violet-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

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
                  {saving ? 'Salvando...' : editingItem ? 'Salvar alterações' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
