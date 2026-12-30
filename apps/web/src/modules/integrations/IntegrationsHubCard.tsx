import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import {
  ArrowUpRight,
  Disc3,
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

const TOPIC_HERO_STYLES: Record<
  NewsTopic,
  { surface: string; glow: string; pill: string; dot: string }
> = {
  tecnologia: {
    surface: 'from-[#0f172a] via-[#131d3b] to-[#0b1020]',
    glow: 'bg-indigo-500/25',
    pill: 'bg-indigo-400/20 text-indigo-200 ring-indigo-300/25',
    dot: 'bg-indigo-500',
  },
  financas: {
    surface: 'from-[#0b1b17] via-[#0e2922] to-[#091210]',
    glow: 'bg-emerald-500/25',
    pill: 'bg-emerald-400/20 text-emerald-200 ring-emerald-300/25',
    dot: 'bg-emerald-500',
  },
  saude: {
    surface: 'from-[#1a1019] via-[#2b1424] to-[#120b12]',
    glow: 'bg-rose-500/25',
    pill: 'bg-rose-400/20 text-rose-200 ring-rose-300/25',
    dot: 'bg-rose-500',
  },
  ciencia: {
    surface: 'from-[#141126] via-[#1f1842] to-[#0d0b1a]',
    glow: 'bg-violet-500/25',
    pill: 'bg-violet-400/20 text-violet-200 ring-violet-300/25',
    dot: 'bg-violet-500',
  },
  negocios: {
    surface: 'from-[#1c160d] via-[#2b2011] to-[#120e09]',
    glow: 'bg-amber-500/25',
    pill: 'bg-amber-400/20 text-amber-200 ring-amber-300/25',
    dot: 'bg-amber-500',
  },
  cultura: {
    surface: 'from-[#1d1124] via-[#2d1638] to-[#120b17]',
    glow: 'bg-fuchsia-500/25',
    pill: 'bg-fuchsia-400/20 text-fuchsia-200 ring-fuchsia-300/25',
    dot: 'bg-fuchsia-500',
  },
  esportes: {
    surface: 'from-[#0d1c14] via-[#122d1e] to-[#09120d]',
    glow: 'bg-lime-500/20',
    pill: 'bg-lime-400/20 text-lime-200 ring-lime-300/25',
    dot: 'bg-lime-500',
  },
  mundo: {
    surface: 'from-[#0c1a24] via-[#10293a] to-[#081118]',
    glow: 'bg-sky-500/25',
    pill: 'bg-sky-400/20 text-sky-200 ring-sky-300/25',
    dot: 'bg-sky-500',
  },
};

const KNOWN_ACRONYMS = new Set([
  'IA',
  'PIB',
  'BC',
  'EUA',
  'ONU',
  'STF',
  'CBF',
  'SUS',
  'NASA',
  'JBS',
  'CR7',
  'PIX',
  'FGTS',
  'INSS',
  'COPOM',
  'IBGE',
  'OMS',
  'FMI',
  'UE',
  'BR',
]);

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
  let title = rawTitle.trim();
  const suffix = ` - ${source}`;
  if (source && title.endsWith(suffix)) {
    title = title.slice(0, -suffix.length).trim();
  }

  // Normaliza manchetes inteiras em caixa alta para leitura mais confortável
  const letters = title.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  const upperLetters = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, '');
  if (letters.length >= 16 && upperLetters.length / letters.length > 0.75) {
    const words = title.split(/\s+/);
    title = words
      .map((word, index) => {
        const bare = word.replace(/[^A-Za-z0-9]/g, '');
        if (KNOWN_ACRONYMS.has(bare)) return word;
        const lower = word.toLowerCase();
        if (index === 0) {
          return lower.charAt(0).toUpperCase() + lower.slice(1);
        }
        return lower;
      })
      .join(' ');
  }

  return title;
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
  const [refreshingNews, setRefreshingNews] = useState(false);
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [controlPending, setControlPending] = useState(false);
  const [liveProgressMs, setLiveProgressMs] = useState(0);
  const [heroIndex, setHeroIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const markImageFailed = useCallback((url: string) => {
    setFailedImages((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
  }, []);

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

  const refreshNewsOnly = useCallback(async () => {
    setRefreshingNews(true);
    try {
      const refreshed = await fetchNewsFeed(token);
      setNews(refreshed);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
      }
    } finally {
      setRefreshingNews(false);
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
      setHeroIndex(0);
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
  const coverUrl =
    nowPlaying?.cover_url && !failedImages[nowPlaying.cover_url]
      ? nowPlaying.cover_url
      : null;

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

  const heroArticles = news?.articles.slice(0, 3) ?? [];
  const safeHeroIndex =
    heroArticles.length > 0 ? Math.min(heroIndex, heroArticles.length - 1) : 0;
  const leadArticle = heroArticles[safeHeroIndex] ?? null;
  const secondaryArticles = news?.articles.slice(3, 7) ?? [];
  const fallbackSecondary =
    secondaryArticles.length > 0
      ? secondaryArticles
      : (news?.articles.filter((a) => a.url !== leadArticle?.url).slice(0, 4) ?? []);
  const leadStyle = leadArticle
    ? TOPIC_HERO_STYLES[leadArticle.topic]
    : TOPIC_HERO_STYLES.tecnologia;

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
      {/* SPOTIFY — Player nativo com backdrop da capa e grade de playlists */}
      <section className="relative flex flex-col overflow-hidden rounded-2xl border border-neutral-200/80 bg-[#0d100f] p-5 text-white shadow-sm lg:col-span-5 dark:border-white/10">
        {/* Backdrop dinâmico derivado da capa do álbum */}
        {coverUrl ? (
          <>
            <img
              src={coverUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-25 blur-3xl saturate-150"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d100f]/45 via-[#0d100f]/82 to-[#0b0d0c]"
            />
          </>
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-60 w-60 rounded-full bg-[#1DB954]/18 blur-3xl"
          />
        )}

        {/* Cabeçalho Spotify */}
        <div className="relative flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <SpotifyMark className="h-5 w-5 shrink-0 text-[#1DB954]" />
            <span className="truncate text-xs font-semibold text-neutral-200">
              {spotify?.connected ? spotify.display_name || 'Spotify' : 'Spotify'}
            </span>
            {nowPlaying?.device_name && (
              <span className="hidden items-center gap-1.5 truncate rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-300 sm:inline-flex">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    nowPlaying.is_playing ? 'bg-[#1DB954]' : 'bg-neutral-400'
                  }`}
                />
                <span className="max-w-[115px] truncate">{nowPlaying.device_name}</span>
              </span>
            )}
          </div>

          {spotify?.connected && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void loadAll()}
                aria-label="Sincronizar Spotify"
                title="Sincronizar"
                className="rounded-full p-1.5 text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleDisconnectSpotify()}
                aria-label="Desconectar Spotify"
                title="Desconectar"
                className="rounded-full p-1.5 text-neutral-300 transition-colors hover:bg-rose-500/20 hover:text-rose-300"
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

        {/* Bloco principal do Player */}
        {nowPlaying ? (
          <div className="relative mt-4">
            <div className="flex items-center gap-4">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={nowPlaying.album_name}
                  referrerPolicy="no-referrer"
                  onError={() => markImageFailed(coverUrl)}
                  className="h-24 w-24 shrink-0 rounded-2xl object-cover shadow-2xl ring-1 ring-white/15"
                />
              ) : (
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1DB954] to-emerald-700 text-neutral-950 shadow-xl">
                  <SpotifyMark className="h-11 w-11" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold tracking-tight text-white">
                      {nowPlaying.track_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-neutral-300">
                      {nowPlaying.artist_name}
                    </p>
                    {nowPlaying.album_name && (
                      <p className="mt-0.5 truncate text-[11px] text-neutral-400">
                        {nowPlaying.album_name}
                      </p>
                    )}
                  </div>
                  {nowPlaying.track_url && (
                    <a
                      href={nowPlaying.track_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Abrir faixa no Spotify"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-neutral-200 transition-colors hover:bg-white/20 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Barra de progresso em largura total */}
            {trackDurationMs > 0 && (
              <div className="mt-4">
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
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md transition-transform group-hover:scale-125"
                    style={{ left: `${progressPct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-neutral-400">
                  <span>{formatDurationMs(liveProgressMs)}</span>
                  <span>-{formatDurationMs(remainingMs)}</span>
                </div>
              </div>
            )}

            {/* Controles de reprodução coesos logo abaixo da barra */}
            <div className="mt-2.5 flex items-center justify-center gap-5">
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
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-neutral-950 shadow-lg transition-transform hover:scale-105 disabled:opacity-50"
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
          <div className="relative flex flex-1 flex-col items-start justify-center py-6">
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

        {/* Playlists em grade visual 2x2 com capas e fallback limpo */}
        {spotify && spotify.playlists.length > 0 && (
          <div className="relative mt-auto pt-5">
            <div className="border-t border-white/10 pt-4">
              <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                Suas playlists
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {spotify.playlists.slice(0, 4).map((pl) => {
                  const plCover =
                    pl.cover_url && !failedImages[pl.cover_url] ? pl.cover_url : null;
                  return (
                    <div
                      key={pl.id}
                      className="group flex min-w-0 items-center gap-2.5 rounded-xl bg-white/[0.06] p-2 ring-1 ring-white/5 transition-colors hover:bg-white/[0.11]"
                    >
                      {plCover ? (
                        <img
                          src={plCover}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => markImageFailed(plCover)}
                          className="h-11 w-11 shrink-0 rounded-lg object-cover shadow-sm"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500/30 to-neutral-800 text-[#1DB954] ring-1 ring-white/10">
                          <Disc3 className="h-5 w-5" strokeWidth={1.75} />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-neutral-100">
                          {pl.name}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] text-neutral-400">
                          {pl.tracks_total > 0
                            ? `${pl.tracks_total} faixas`
                            : 'Abrir playlist'}
                        </p>
                      </div>

                      {pl.uri ? (
                        <button
                          type="button"
                          disabled={controlPending}
                          onClick={() =>
                            void handleControl({ action: 'play', context_uri: pl.uri! })
                          }
                          aria-label={`Tocar ${pl.name}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-neutral-950 shadow-sm transition-transform hover:scale-105 hover:bg-[#1ed760] disabled:opacity-40"
                        >
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </button>
                      ) : pl.external_url ? (
                        <a
                          href={pl.external_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Abrir ${pl.name}`}
                          className="shrink-0 p-1 text-neutral-400 hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* RADAR DO DIA — Estilo Newsroom: linha única sem scrollbar + hero carrossel + Top Stories */}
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
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {news?.topics.length ?? 0}{' '}
              {(news?.topics.length ?? 0) === 1 ? 'tópico' : 'tópicos'}
            </span>
            <button
              type="button"
              disabled={refreshingNews}
              onClick={() => void refreshNewsOnly()}
              aria-label="Atualizar notícias"
              title="Atualizar notícias"
              className="rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingNews ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          </div>
        </div>

        {/* Barra de tópicos em linha única com scrollbar oculta e fade lateral */}
        {news && (
          <div className="relative mt-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pr-8 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {TOPIC_OPTIONS.map((opt) => {
                const active = news.topics.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={savingTopics}
                    aria-pressed={active}
                    onClick={() => void handleToggleTopic(opt.value)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 bottom-0 w-10 bg-gradient-to-l from-white to-transparent dark:from-slate-900"
            />
          </div>
        )}

        {/* Hero Feature Card estilo Newsroom com paginação de destaques */}
        {leadArticle && (
          <div
            className={`relative mt-3.5 overflow-hidden rounded-2xl bg-gradient-to-br ${leadStyle.surface} p-4.5 text-white shadow-sm ring-1 ring-white/10`}
          >
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-12 -right-10 h-40 w-40 rounded-full ${leadStyle.glow} blur-3xl`}
            />

            <div className="relative flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide ring-1 ${leadStyle.pill}`}
              >
                {TOPIC_LABELS[leadArticle.topic]}
              </span>
              <a
                href={leadArticle.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir matéria em destaque"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
              >
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>

            <a
              href={leadArticle.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative mt-3 block"
            >
              <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-white group-hover:underline group-hover:decoration-white/40 group-hover:underline-offset-4">
                {cleanHeadline(leadArticle.title, leadArticle.source)}
              </h3>
            </a>

            <div className="relative mt-3.5 flex items-center justify-between gap-3">
              <p className="truncate text-[11px] text-white/65">
                {leadArticle.source} · {formatRelativePublished(leadArticle.published_at)}
              </p>

              {heroArticles.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Destaques do dia"
                  className="flex shrink-0 items-center gap-1.5"
                >
                  {heroArticles.map((item, idx) => {
                    const selected = idx === safeHeroIndex;
                    return (
                      <button
                        key={`${item.url}-dot-${idx}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-label={`Destaque ${idx + 1}`}
                        onClick={() => setHeroIndex(idx)}
                        className={`h-1.5 rounded-full transition-all ${
                          selected
                            ? 'w-5 bg-white'
                            : 'w-1.5 bg-white/35 hover:bg-white/60'
                        }`}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Principais notícias */}
        {fallbackSecondary.length > 0 && (
          <div className="mt-4 flex flex-1 flex-col">
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Principais notícias
              </h3>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Últimos 7 dias
              </span>
            </div>

            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {fallbackSecondary.map((article, idx) => {
                const topicStyle = TOPIC_HERO_STYLES[article.topic];
                return (
                  <li key={`${article.url}-${idx}`}>
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group -mx-2 flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${topicStyle.dot}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-medium leading-relaxed text-slate-800 group-hover:text-indigo-600 dark:text-slate-200 dark:group-hover:text-indigo-300">
                          {cleanHeadline(article.title, article.source)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                          <span className="font-medium text-slate-500 dark:text-slate-400">
                            {TOPIC_LABELS[article.topic]}
                          </span>{' '}
                          · {article.source} ·{' '}
                          {formatRelativePublished(article.published_at)}
                        </p>
                      </div>
                      <ArrowUpRight
                        className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600 dark:text-slate-600 dark:group-hover:text-indigo-300"
                        strokeWidth={1.75}
                      />
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
