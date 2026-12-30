import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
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

const TOPIC_LABELS: Record<NewsTopic, string> = {
  tecnologia: 'Tecnologia',
  financas: 'Finanças',
  saude: 'Saúde',
  ciencia: 'Ciência',
  negocios: 'Negócios',
  cultura: 'Cultura',
  esportes: 'Esportes',
  mundo: 'Mundo',
};

function formatDurationMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function formatRelativePublished(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'agora';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `há ${days}d`;
}

function cleanHeadline(rawTitle: string, source: string): string {
  const suffix = ` - ${source}`;
  if (source && rawTitle.endsWith(suffix)) {
    return rawTitle.slice(0, -suffix.length).trim();
  }
  return rawTitle;
}

function SpotifyMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.58 14.42a.75.75 0 0 1-1.03.25c-2.82-1.72-6.37-2.11-10.55-1.15a.75.75 0 1 1-.33-1.46c4.58-1.05 8.51-.6 11.66 1.33.35.22.46.68.25 1.03Zm1.22-2.72a.94.94 0 0 1-1.29.31c-3.23-1.99-8.15-2.56-11.97-1.4a.94.94 0 0 1-.55-1.8c4.36-1.32 9.78-.68 13.5 1.6.44.27.58.85.31 1.29Zm.11-2.83C14.04 8.57 7.66 8.36 3.96 9.48a1.12 1.12 0 1 1-.65-2.15c4.25-1.29 11.3-1.04 15.74 1.6a1.12 1.12 0 0 1-1.14 1.94Z" />
    </svg>
  );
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

  const leadArticle = news?.articles[0] ?? null;
  const secondaryArticles = news?.articles.slice(1, 5) ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* SPOTIFY — Surface inspirada no player nativo */}
      <section className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-neutral-200/80 bg-neutral-950 p-5 text-white shadow-sm lg:col-span-5 dark:border-neutral-800">
        {/* Ambient glow sutil */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-[#1DB954]/20 blur-3xl"
        />

        <div className="relative flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <SpotifyMark className="h-5 w-5 shrink-0 text-[#1DB954]" />
            <span className="truncate text-xs font-semibold tracking-wide text-neutral-300">
              {spotify?.connected
                ? nowPlaying?.device_name
                  ? `${spotify.display_name || 'Spotify'} · ${nowPlaying.device_name}`
                  : spotify.display_name || 'Spotify'
                : 'Spotify'}
            </span>
          </div>

          {spotify?.connected && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void loadAll()}
                aria-label="Sincronizar Spotify"
                title="Sincronizar"
                className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleDisconnectSpotify()}
                aria-label="Desconectar Spotify"
                title="Desconectar"
                className="rounded-full p-1.5 text-neutral-400 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
              >
                <Unplug className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="relative mt-3 rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-200"
          >
            {error}
          </p>
        )}

        {nowPlaying ? (
          <div className="relative mt-5 flex flex-1 flex-col justify-between gap-4">
            <div className="flex items-center gap-4">
              {nowPlaying.cover_url ? (
                <img
                  src={nowPlaying.cover_url}
                  alt={nowPlaying.album_name}
                  className="h-20 w-20 shrink-0 rounded-xl object-cover shadow-lg ring-1 ring-white/10"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#1DB954] text-neutral-950">
                  <SpotifyMark className="h-10 w-10" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold tracking-tight text-white">
                      {nowPlaying.track_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-neutral-400">
                      {nowPlaying.artist_name}
                    </p>
                  </div>
                  {nowPlaying.track_url && (
                    <a
                      href={nowPlaying.track_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir no Spotify"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-neutral-300 transition-colors hover:bg-white/20 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </a>
                  )}
                </div>

                {trackDurationMs > 0 && (
                  <div className="mt-3.5">
                    <div
                      role="slider"
                      tabIndex={0}
                      aria-label="Progresso da música"
                      aria-valuemin={0}
                      aria-valuemax={trackDurationMs}
                      aria-valuenow={liveProgressMs}
                      onClick={handleSeekClick}
                      className="group relative h-1.5 w-full cursor-pointer rounded-full bg-white/15"
                    >
                      <div
                        className="h-full rounded-full bg-[#1DB954] transition-[width] duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                      <span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform group-hover:scale-125"
                        style={{ left: `${progressPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-neutral-400">
                      <span>{formatDurationMs(liveProgressMs)}</span>
                      <span>-{formatDurationMs(remainingMs)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Controles de reprodução */}
            <div className="flex items-center justify-center gap-5 py-1">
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
                    ? 'text-[#1DB954]'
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
                    ? 'text-[#1DB954]'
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
          <div className="relative flex flex-1 flex-col items-start justify-center py-8">
            <p className="text-lg font-semibold tracking-tight text-white">
              {spotify?.connected ? 'Nada tocando agora' : 'Sua trilha do dia'}
            </p>
            <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-neutral-400">
              {spotify?.fallback_message ??
                'Conecte sua conta para controlar músicas e abrir suas playlists direto daqui.'}
            </p>
            {spotify?.configured && !spotify.connected && (
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleConnectSpotify()}
                className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2 text-xs font-bold text-neutral-950 transition-transform hover:scale-[1.02] hover:bg-[#1ed760] disabled:opacity-50"
              >
                <SpotifyMark className="h-4 w-4" />
                {spotifyBusy ? 'Conectando...' : 'Conectar Spotify'}
              </button>
            )}
          </div>
        )}

        {/* Playlists em grade visual 2x2 */}
        {spotify && spotify.playlists.length > 0 && (
          <div className="relative mt-4 border-t border-white/10 pt-3.5">
            <div className="grid grid-cols-2 gap-2">
              {spotify.playlists.slice(0, 4).map((pl) => (
                <div
                  key={pl.id}
                  className="group flex min-w-0 items-center gap-2 rounded-lg bg-white/5 p-1.5 transition-colors hover:bg-white/10"
                >
                  {pl.cover_url ? (
                    <img
                      src={pl.cover_url}
                      alt=""
                      className="h-8 w-8 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-white/10 text-[#1DB954]">
                      <SpotifyMark className="h-4 w-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-neutral-200">
                    {pl.name}
                  </span>
                  {pl.uri ? (
                    <button
                      type="button"
                      disabled={controlPending}
                      onClick={() =>
                        void handleControl({ action: 'play', context_uri: pl.uri! })
                      }
                      aria-label={`Tocar ${pl.name}`}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-neutral-950 opacity-90 transition-all hover:scale-105 hover:opacity-100 disabled:opacity-40"
                    >
                      <Play className="ml-0.5 h-3 w-3 fill-current" />
                    </button>
                  ) : pl.external_url ? (
                    <a
                      href={pl.external_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir ${pl.name}`}
                      className="shrink-0 p-1 text-neutral-400 hover:text-white"
                    >
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* RADAR DO DIA — Layout editorial limpo */}
      <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              Radar do Dia
            </h2>
            {news?.source_mode === 'live' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Ao vivo
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {news?.topics.length ?? 0}{' '}
            {(news?.topics.length ?? 0) === 1 ? 'tópico' : 'tópicos'}
          </span>
        </div>

        {/* Barra de tópicos em linha única com scroll horizontal suave */}
        {news && (
          <div className="mt-3 flex items-center gap-1 overflow-x-auto border-b border-slate-100 pb-2.5 dark:border-slate-800">
            {TOPIC_OPTIONS.map((opt) => {
              const active = news.topics.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingTopics}
                  aria-pressed={active}
                  onClick={() => void handleToggleTopic(opt.value)}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Manchete principal */}
        {leadArticle && (
          <a
            href={leadArticle.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-4 block rounded-xl border border-slate-100 bg-slate-50/70 p-4 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  {TOPIC_LABELS[leadArticle.topic]}
                </span>
                <span>·</span>
                <span>{leadArticle.source}</span>
                <span>·</span>
                <span>{formatRelativePublished(leadArticle.published_at)}</span>
              </div>
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-900 dark:group-hover:text-white"
                strokeWidth={1.75}
              />
            </div>
            <h3 className="mt-1.5 text-base font-semibold leading-snug tracking-tight text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-300">
              {cleanHeadline(leadArticle.title, leadArticle.source)}
            </h3>
          </a>
        )}

        {/* Lista editorial numerada */}
        {secondaryArticles.length > 0 && (
          <ol className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70">
            {secondaryArticles.map((article, idx) => (
              <li key={`${article.url}-${idx}`}>
                <a
                  href={article.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start gap-3 py-2.5 transition-colors"
                >
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-300 dark:text-slate-600">
                    {String(idx + 2).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs font-medium leading-relaxed text-slate-800 group-hover:text-indigo-600 dark:text-slate-200 dark:group-hover:text-indigo-300">
                      {cleanHeadline(article.title, article.source)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                      {article.source} · {TOPIC_LABELS[article.topic]} ·{' '}
                      {formatRelativePublished(article.published_at)}
                    </p>
                  </div>
                  <ArrowUpRight
                    className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-700 dark:text-slate-600 dark:group-hover:text-slate-200"
                    strokeWidth={1.75}
                  />
                </a>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
