import { useEffect, useState } from 'react';
import { ExternalLink, Flame, Music2, Newspaper, RefreshCw, Unplug } from 'lucide-react';
import type {
  NewsFeedResponse,
  NewsTopic,
  SpotifyStatusResponse,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';
import {
  disconnectSpotifyApi,
  fetchNewsFeed,
  fetchSpotifyAuthUrl,
  fetchSpotifyStatus,
  saveNewsTopicsApi,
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
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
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

    if (spRes.status === 'fulfilled') setSpotify(spRes.value);
    if (newsRes.status === 'fulfilled') setNews(newsRes.value);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([fetchSpotifyStatus(token), fetchNewsFeed(token)])
      .then(([spRes, newsRes]) => {
        if (cancelled) return;
        if (spRes.status === 'fulfilled') setSpotify(spRes.value);
        if (newsRes.status === 'fulfilled') setNews(newsRes.value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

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

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Spotify */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400">
              <Music2 className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">Spotify</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {spotify?.connected
                  ? spotify.display_name || 'Conta conectada'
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={spotifyBusy}
                onClick={() => void handleDisconnectSpotify()}
                aria-label="Desconectar Spotify"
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

        {spotify?.now_playing ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
            {spotify.now_playing.cover_url && (
              <img
                src={spotify.now_playing.cover_url}
                alt={spotify.now_playing.album_name}
                className="h-12 w-12 shrink-0 rounded-lg object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {spotify.now_playing.track_name}
              </p>
              <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                {spotify.now_playing.artist_name}
              </p>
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
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {pl.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {pl.tracks_total} faixas
                  </span>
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
