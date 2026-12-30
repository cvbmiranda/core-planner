import type { MediaCoverSearchResult, MediaKind } from '@core-planner/shared-types';
import { env } from '../../config/env.js';

const CACHE_TTL_MS = 15 * 60 * 1000;
const coverCache = new Map<
  string,
  { results: MediaCoverSearchResult[]; fetchedAt: number }
>();

export function isTrustedMediaCoverUrl(rawUrl: string): boolean {
  if (rawUrl.length > 600) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (/^is\d+-ssl\.mzstatic\.com$/.test(host)) return true;
    if (host === 'static.tvmaze.com') return true;
    if (host === 'm.media-amazon.com') return true;
    if (host.endsWith('.steamstatic.com')) return true;
    return false;
  } catch {
    return false;
  }
}

function upgradeItunesArtwork(url: string): string {
  return url
    .replace(/^http:\/\//i, 'https://')
    .replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, '/400x600bb.jpg');
}

function resizeImdbPoster(url: string): string {
  const httpsUrl = url.replace(/^http:\/\//i, 'https://');
  return httpsUrl.replace(/\._V1_\.(jpg|png|webp)$/i, '._V1_UX360_.jpg');
}

async function searchMovieCovers(query: string): Promise<MediaCoverSearchResult[]> {
  const results: MediaCoverSearchResult[] = [];
  const seen = new Set<string>();

  // 1) IMDb Suggestion API (funciona com títulos em português e inglês, sem chave)
  try {
    const imdbUrl = `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(query)}.json`;
    const res = await fetch(imdbUrl, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = (await res.json()) as {
        d?: Array<{
          l?: string;
          qid?: string;
          s?: string;
          y?: number;
          i?: { imageUrl?: string };
        }>;
      };
      for (const item of data.d ?? []) {
        if (!item.l || !item.i?.imageUrl) continue;
        if (item.qid && item.qid !== 'movie' && item.qid !== 'tvMovie') continue;
        const coverUrl = resizeImdbPoster(item.i.imageUrl);
        if (!isTrustedMediaCoverUrl(coverUrl) || seen.has(coverUrl)) continue;
        seen.add(coverUrl);
        const subtitleParts = [
          item.y ? String(item.y) : '',
          item.s ? item.s.split(',').slice(0, 2).join(', ') : '',
        ].filter(Boolean);
        results.push({
          title: item.l.slice(0, 140),
          subtitle: subtitleParts.join(' · ').slice(0, 120) || null,
          progress_total: null,
          progress_unit: 'min',
          cover_url: coverUrl,
          source: 'imdb',
        });
        if (results.length >= 6) break;
      }
    }
  } catch {
    // Fallback para iTunes abaixo
  }

  // 2) Fallback: iTunes Search API (US/BR)
  if (results.length < 3) {
    const url = `https://itunes.apple.com/search?media=movie&limit=6&term=${encodeURIComponent(query)}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            trackName?: string;
            artistName?: string;
            releaseDate?: string;
            trackTimeMillis?: number;
            artworkUrl100?: string;
          }>;
        };
        for (const item of data.results ?? []) {
          if (!item.trackName || !item.artworkUrl100) continue;
          const coverUrl = upgradeItunesArtwork(item.artworkUrl100);
          if (!isTrustedMediaCoverUrl(coverUrl) || seen.has(coverUrl)) continue;
          seen.add(coverUrl);
          const year = item.releaseDate ? item.releaseDate.slice(0, 4) : '';
          const subtitleParts = [item.artistName?.trim(), year].filter(Boolean);
          const minutes =
            typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 60_000
              ? Math.round(item.trackTimeMillis / 60_000)
              : null;
          results.push({
            title: item.trackName.slice(0, 140),
            subtitle: subtitleParts.join(' · ').slice(0, 120) || null,
            progress_total: minutes,
            progress_unit: minutes ? 'min' : null,
            cover_url: coverUrl,
            source: 'itunes',
          });
          if (results.length >= 6) break;
        }
      }
    } catch {
      // Fallback silencioso
    }
  }

  return results;
}

async function searchSeriesCovers(query: string): Promise<MediaCoverSearchResult[]> {
  const results: MediaCoverSearchResult[] = [];
  const seen = new Set<string>();

  try {
    const tvUrl = `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`;
    const res = await fetch(tvUrl, { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        show?: {
          name?: string;
          premiered?: string | null;
          genres?: string[];
          image?: { medium?: string; original?: string } | null;
        };
      }>;
      for (const entry of data) {
        const show = entry.show;
        const rawCover = show?.image?.medium || show?.image?.original || '';
        if (!show?.name || !rawCover) continue;
        const coverUrl = rawCover.replace(/^http:\/\//i, 'https://');
        if (!isTrustedMediaCoverUrl(coverUrl) || seen.has(coverUrl)) continue;
        seen.add(coverUrl);
        const year = show.premiered ? show.premiered.slice(0, 4) : '';
        const genre = show.genres?.[0] ?? '';
        const subtitleParts = [year, genre].filter(Boolean);
        results.push({
          title: show.name.slice(0, 140),
          subtitle: subtitleParts.join(' · ').slice(0, 120) || null,
          progress_total: null,
          progress_unit: 'ep',
          cover_url: coverUrl,
          source: 'tvmaze',
        });
        if (results.length >= 6) break;
      }
    }
  } catch {
    // Fallback abaixo
  }

  if (results.length < 3) {
    try {
      const itunesUrl = `https://itunes.apple.com/search?media=tvShow&entity=tvSeason&country=BR&limit=6&term=${encodeURIComponent(query)}`;
      const res = await fetch(itunesUrl, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            collectionName?: string;
            artistName?: string;
            releaseDate?: string;
            trackCount?: number;
            artworkUrl100?: string;
          }>;
        };
        for (const item of data.results ?? []) {
          const name = item.collectionName || item.artistName;
          if (!name || !item.artworkUrl100) continue;
          const coverUrl = upgradeItunesArtwork(item.artworkUrl100);
          if (!isTrustedMediaCoverUrl(coverUrl) || seen.has(coverUrl)) continue;
          seen.add(coverUrl);
          const year = item.releaseDate ? item.releaseDate.slice(0, 4) : '';
          results.push({
            title: name.slice(0, 140),
            subtitle: year || null,
            progress_total:
              typeof item.trackCount === 'number' && item.trackCount > 0
                ? Math.trunc(item.trackCount)
                : null,
            progress_unit: 'ep',
            cover_url: coverUrl,
            source: 'itunes',
          });
          if (results.length >= 6) break;
        }
      }
    } catch {
      // Fallback silencioso
    }
  }

  return results;
}

async function searchGameCovers(query: string): Promise<MediaCoverSearchResult[]> {
  const results: MediaCoverSearchResult[] = [];
  const seen = new Set<string>();
  const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=portuguese&cc=BR`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        id?: number;
        name?: string;
        tiny_image?: string;
      }>;
    };
    for (const item of data.items ?? []) {
      if (!item.name || (!item.id && !item.tiny_image)) continue;
      const coverUrl = item.id
        ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${item.id}/header.jpg`
        : (item.tiny_image ?? '').replace(/^http:\/\//i, 'https://');
      if (!isTrustedMediaCoverUrl(coverUrl) || seen.has(coverUrl)) continue;
      seen.add(coverUrl);
      results.push({
        title: item.name.slice(0, 140),
        subtitle: 'PC / Steam',
        progress_total: 100,
        progress_unit: '%',
        cover_url: coverUrl,
        source: 'steam',
      });
      if (results.length >= 6) break;
    }
  } catch {
    // Fallback silencioso
  }
  return results;
}

export async function searchMediaCovers(
  kind: MediaKind,
  query: string
): Promise<MediaCoverSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `${kind}:${trimmed.toLowerCase()}`;
  const cached = coverCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.results;
  }

  if (env.NODE_ENV === 'test') {
    return [];
  }

  const results =
    kind === 'movie'
      ? await searchMovieCovers(trimmed)
      : kind === 'series'
        ? await searchSeriesCovers(trimmed)
        : await searchGameCovers(trimmed);

  if (coverCache.size >= 120) {
    const oldest = coverCache.keys().next().value;
    if (oldest) coverCache.delete(oldest);
  }
  coverCache.set(cacheKey, { results, fetchedAt: Date.now() });
  return results;
}
