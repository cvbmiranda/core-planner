import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import {
  ExternalLink,
  Flame,
  Music2,
  Newspaper,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Unplug,
} from 'lucide-react';
import type {
  NewsFeedResponse,
  NewsTopic,
  SpotifyStatusResponse,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';
import {
  controlSpotifyApi,
  disconnectSpotifyApi,
  fetchNewsFeed,
  fetchSpotifyAuthUrl,
  fetchSpotifyStatus,
  saveNewsTopicsApi,
  type SpotifyControlCommand,
} from './integrations.api';

const TOPIC_OPTIONS: Array<{ value: NewsTopic; label: string }> = [
  { value: 'tecnologia', label: 'Tecnologia' },
  { value: 'financas', label: 'Finanças' },
  { value: 'saude', label: 'Saúde' },
  { value: 'ciencia', label: 'Ciência' },
  { value: 'negocios', label: 'Negócios' },
  { value: 'cultura', label: 'Cultura' },
  { value: 'esportes', label: 'Esportes' },
  { value: 'mundo', label: 'Mundo' },
];

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

interface IntegrationsHubCardProps {
  token: string;
  onUnauthorized: () => void;
}

export function IntegrationsHubCard({ token, onUnauthorized }: IntegrationsHubCardProps) {
  const [spotify, setSpotify] = useState<SpotifyStatusResponse | null>(null);
  const [news, setNews] = useState<NewsFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingTopics, setSavingTopics] = useState(false);
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [controlPending, setControlPending] = useState(false);
  const [liveProgressMs, setLiveProgressMs] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const refreshSpotifyOnly = useCallback(async () => {
    try {
      const sp = await fetchSpotifyStatus(token);
      setSpotify(sp);
      setLiveProgressMs(sp.now_playing?.progress_ms ?? 0);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
      }
    }
  }, [token, onUnauthorized]);

  const loadAll = useCallback(async () => {
    setError(null);
    const [spRes, newsRes] = await Promise.allSettled([
      fetchSpotifyStatus(token),
      fetchNewsFeed(token),
    ]);

    if (
      (spRes.status === 'rejected' &&
        spRes.reason instanceof ApiError &&
        spRes.reason.status === 401) ||
      (newsRes.status === 'rejected' &&
        newsRes.reason instanceof ApiError &&
        newsRes.reason.status === 401)
    ) {
      onUnauthorized();
      return;
    }

    if (spRes.status === 'fulfilled') {
      setSpotify(spRes.value);
      setLiveProgressMs(spRes.value.now_playing?.progress_ms ?? 0);
    }
    if (newsRes.status === 'fulfilled') setNews(newsRes.value);
  }, [token, onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([fetchSpotifyStatus(token), fetchNewsFeed(token)])
      .then(([spRes, newsRes]) => {
        if (cancelled) return;
        if (spRes.status === 'fulfilled') {
          setSpotify(spRes.value);
          setLiveProgressMs(spRes.value.now_playing?.progress_ms ?? 0);
        }
        if (newsRes.status === 'fulfilled') setNews(newsRes.value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Smooth local 1s progress ticker while a track is actively playing
  const isPlaying = Boolean(spotify?.now_playing?.is_playing);
  const trackDurationMs = spotify?.now_playing?.duration_ms ?? 0;

  useEffect(() => {
    if (!isPlaying || trackDurationMs <= 0) return;
    const id = window.setInterval(() => {
      setLiveProgressMs((prev) => {
        const next = prev + 1000;
        return next >= trackDurationMs ? trackDurationMs : next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, trackDurationMs]);

  const handleControl = async (command: SpotifyControlCommand) => {
    if (controlPending) return;
    setControlPending(true);
    setError(null);
    try {
      await controlSpotifyApi(token, command);
      window.setTimeout(() => {
        void refreshSpotifyOnly();
      }, 350);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Não foi possível controlar o Spotify.'
      );
    } finally {
      setControlPending(false);
    }
  };

  const handleSeekClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!trackDurationMs || controlPending) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const nextMs = Math.round(ratio * trackDurationMs);
    setLiveProgressMs(nextMs);
    void handleControl({ action: 'seek', position_ms: nextMs });
  };

  const handleConnectSpotify = async () => {
    if (spotifyBusy) return;
    setSpotifyBusy(true);
    setError(null);
    try {
      const url = await fetchSpotifyAuthUrl(token);
      window.location.href = url;
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível iniciar login Spotify.'
      );
      setSpotifyBusy(false);
    }
  };

  const handleDisconnectSpotify = async () => {
    if (spotifyBusy) return;
    setSpotifyBusy(true);
    setError(null);
    try {
      await disconnectSpotifyApi(token);
      const updated = await fetchSpotifyStatus(token);
      setSpotify(updated);
      setLiveProgressMs(0);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao desconectar Spotify.');
    } finally {
      setSpotifyBusy(false);
    }
  };

  const handleToggleTopic = async (topic: NewsTopic) => {
    if (savingTopics || !news) return;
    const exists = news.topics.includes(topic);
    if (exists && news.topics.length === 1) return;
    const nextTopics = exists
      ? news.topics.filter((t) => t !== topic)
      : [...news.topics, topic];

    setSavingTopics(true);
    setError(null);
    try {
      await saveNewsTopicsApi(token, nextTopics);
      const refreshed = await fetchNewsFeed(token);
      setNews(refreshed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar tópicos.');
    } finally {
      setSavingTopics(false);
    }
  };

  if (loading && !spotify && !news) {
    return null;
  }

  const nowPlaying = spotify?.now_playing ?? null;
  const progressPct =
    trackDurationMs > 0
      ? Math.min(100, Math.round((liveProgressMs / trackDurationMs) * 1000) / 10)
      : 0;
  const remainingMs = Math.max(0, trackDurationMs - liveProgressMs);
  const nextRepeatState =
    nowPlaying?.repeat_state === 'off'
      ? 'context'
      : nowPlaying?.repeat_state === 'context'
        ? 'track'
        : 'off';

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Spotify Rich Player */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <Music2 className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">Spotify</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {spotify?.connected
                  ? nowPlaying?.device_name
                    ? `${spotify.display_name || 'Conectado'} • ${nowPlaying.device_name}`
                    : spotify.display_name || 'Conta conectada'
                  : 'Tocando agora e playlists'}
              </p>
            </div>
          </div>

          {spotify?.connected && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void loadAll()}
                aria-label="Atualizar Spotify"
                title="Atualizar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleDisconnectSpotify()}
                aria-label="Desconectar Spotify"
                title="Desconectar Spotify"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
              >
                <Unplug className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {nowPlaying ? (
          <div className="mt-4 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-neutral-950 via-neutral-900 to-emerald-950/90 p-4 text-white shadow-sm">
            <div className="flex items-center gap-3.5">
              {nowPlaying.cover_url ? (
                <img
                  src={nowPlaying.cover_url}
                  alt={nowPlaying.album_name}
                  className="h-18 w-18 shrink-0 rounded-xl object-cover shadow-md"
                />
              ) : (
                <span className="flex h-18 w-18 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-neutral-950">
                  <Music2 className="h-8 w-8" strokeWidth={2} />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold leading-tight text-white">
                      {nowPlaying.track_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-neutral-300">
                      {nowPlaying.artist_name}
                    </p>
                  </div>
                  {nowPlaying.track_url && (
                    <a
                      href={nowPlaying.track_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir música no Spotify"
                      title="Abrir no Spotify"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 text-white/80 transition-colors hover:border-white hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </a>
                  )}
                </div>

                {/* Progress bar */}
                {trackDurationMs > 0 && (
                  <div className="mt-3">
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Progresso da música"
                      aria-valuemin={0}
                      aria-valuemax={trackDurationMs}
                      aria-valuenow={liveProgressMs}
                      onClick={handleSeekClick}
                      className="group relative h-1.5 w-full cursor-pointer rounded-full bg-white/25"
                    >
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                      <span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400 shadow-xs transition-transform group-hover:scale-125"
                        style={{ left: `${progressPct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] font-medium tabular-nums text-neutral-400">
                      <span>{formatDurationMs(liveProgressMs)}</span>
                      <span>-{formatDurationMs(remainingMs)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Transport controls */}
            <div className="mt-3.5 flex items-center justify-center gap-4">
              <button
                type="button"
                disabled={controlPending}
                onClick={() =>
                  void handleControl({
                    action: 'shuffle',
                    state: !nowPlaying.shuffle_state,
                  })
                }
                aria-label="Alternar ordem aleatória"
                aria-pressed={Boolean(nowPlaying.shuffle_state)}
                className={`rounded-full p-1.5 transition-colors disabled:opacity-40 ${
                  nowPlaying.shuffle_state
                    ? 'text-emerald-400'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Shuffle className="h-4 w-4" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={controlPending}
                onClick={() => void handleControl({ action: 'previous' })}
                aria-label="Faixa anterior"
                className="rounded-full p-1.5 text-neutral-200 transition-colors hover:text-white disabled:opacity-40"
              >
                <SkipBack className="h-4.5 w-4.5 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={controlPending}
                onClick={() =>
                  void handleControl({
                    action: nowPlaying.is_playing ? 'pause' : 'play',
                  })
                }
                aria-label={nowPlaying.is_playing ? 'Pausar' : 'Reproduzir'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-neutral-950 shadow-md transition-transform hover:scale-105 disabled:opacity-50"
              >
                {nowPlaying.is_playing ? (
                  <Pause className="h-5 w-5 fill-current" strokeWidth={1.75} />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" strokeWidth={1.75} />
                )}
              </button>

              <button
                type="button"
                disabled={controlPending}
                onClick={() => void handleControl({ action: 'next' })}
                aria-label="Próxima faixa"
                className="rounded-full p-1.5 text-neutral-200 transition-colors hover:text-white disabled:opacity-40"
              >
                <SkipForward className="h-4.5 w-4.5 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={controlPending}
                onClick={() =>
                  void handleControl({ action: 'repeat', state: nextRepeatState })
                }
                aria-label="Alternar repetição"
                className={`rounded-full p-1.5 transition-colors disabled:opacity-40 ${
                  nowPlaying.repeat_state && nowPlaying.repeat_state !== 'off'
                    ? 'text-emerald-400'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {nowPlaying.repeat_state === 'track' ? (
                  <Repeat1 className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Repeat className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3 rounded-xl border border-dashed border-slate-200 p-3.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <p>
              {spotify?.fallback_message ??
                'Conecte sua conta Spotify para visualizar o que está tocando.'}
            </p>
            {spotify?.configured && !spotify.connected && (
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleConnectSpotify()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Music2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                {spotifyBusy ? 'Redirecionando...' : 'Conectar Spotify'}
              </button>
            )}
          </div>
        )}

        {spotify && spotify.playlists.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Playlists
            </p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {spotify.playlists.slice(0, 4).map((pl) => (
                <li
                  key={pl.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 dark:bg-slate-950/40"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {pl.cover_url && (
                      <img
                        src={pl.cover_url}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded object-cover"
                      />
                    )}
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {pl.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {pl.tracks_total > 0 && (
                      <span className="tabular-nums text-[11px] text-slate-500">
                        {pl.tracks_total}
                      </span>
                    )}
                    {pl.uri && (
                      <button
                        type="button"
                        disabled={controlPending}
                        onClick={() =>
                          void handleControl({ action: 'play', context_uri: pl.uri! })
                        }
                        aria-label={`Tocar playlist ${pl.name}`}
                        title="Tocar playlist"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        <Play className="ml-0.5 h-3 w-3 fill-current" />
                      </button>
                    )}
                    {pl.external_url && (
                      <a
                        href={pl.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir ${pl.name} no Spotify`}
                        className="rounded p-1 text-slate-400 hover:text-emerald-500"
                      >
                        <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Notícias e Trends do Dia */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
              <Newspaper className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Notícias &amp; Trends do Dia
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {news?.source_mode === 'live'
                  ? 'Atualizado com cache no servidor'
                  : 'Modo resumo seguro (fallback offline)'}
              </p>
            </div>
          </div>
        </div>

        {/* Topic pills */}
        {news && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {TOPIC_OPTIONS.map((opt) => {
              const active = news.topics.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingTopics}
                  aria-pressed={active}
                  onClick={() => void handleToggleTopic(opt.value)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Trends */}
        {news && news.trends.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {news.trends.slice(0, 3).map((trend, idx) => (
              <span
                key={`${trend.topic}-${idx}`}
                className="inline-flex max-w-full items-center gap-1 rounded-lg bg-amber-50/80 px-2.5 py-1 text-[11px] font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <Flame className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{trend.title}</span>
              </span>
            ))}
          </div>
        )}

        {/* Articles */}
        {news && news.articles.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
            {news.articles.slice(0, 5).map((article, idx) => (
              <li key={`${article.url}-${idx}`} className="py-2">
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                      {article.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {article.source} • #{article.topic}
                    </p>
                  </div>
                  <ExternalLink
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-indigo-600"
                    strokeWidth={1.75}
                  />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
