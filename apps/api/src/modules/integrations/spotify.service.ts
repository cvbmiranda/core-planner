import crypto from 'node:crypto';
import type {
  SpotifyNowPlaying,
  SpotifyPlaylistSummary,
  SpotifyStatusResponse,
} from '@core-planner/shared-types';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';

interface SpotifyConnectionRow {
  user_id: string;
  spotify_user_id: string | null;
  display_name: string | null;
  refresh_token_enc: string;
  scope: string | null;
}

const SPOTIFY_SCOPES = [
  'user-read-currently-playing',
  'user-read-playback-state',
  'user-modify-playback-state',
  'playlist-read-private',
].join(' ');

const ENCRYPTION_KEY = crypto.scryptSync(
  env.SPOTIFY_TOKEN_ENCRYPTION_KEY || env.JWT_SECRET,
  'core-planner-spotify-v4',
  32
);

export function isSpotifyConfigured(): boolean {
  return Boolean(
    env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET && env.SPOTIFY_REDIRECT_URI
  );
}

export function encryptSpotifyRefreshToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSpotifyRefreshToken(encoded: string): string {
  const [ivB64, tagB64, dataB64] = encoded.split('.');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Formato de token criptografado inválido.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    ENCRYPTION_KEY,
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

export function createSpotifyOAuthState(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + 10 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`spotify-state:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySpotifyOAuthState(state: string): string | null {
  const [payload, sig] = state.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`spotify-state:${payload}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

export function buildSpotifyAuthUrl(userId: string): string {
  const state = createSpotifyOAuthState(userId);
  const params = new URLSearchParams({
    client_id: env.SPOTIFY_CLIENT_ID,
    response_type: 'code',
    redirect_uri: env.SPOTIFY_REDIRECT_URI,
    scope: SPOTIFY_SCOPES,
    state,
    show_dialog: 'true',
  });
  return `https://accounts.spotify.com/authorize?${params.toString()}`;
}

async function exchangeSpotifyToken(
  params: URLSearchParams
): Promise<{ access_token: string; refresh_token?: string; scope?: string }> {
  const basic = Buffer.from(
    `${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`,
    'utf8'
  ).toString('base64');

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(6000),
  });

  if (!response.ok) {
    throw new Error(`Spotify token exchange failed (${response.status}).`);
  }
  return (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    scope?: string;
  };
}

export async function completeSpotifyCallback(
  userId: string,
  code: string
): Promise<void> {
  const tokenData = await exchangeSpotifyToken(
    new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: env.SPOTIFY_REDIRECT_URI,
    })
  );

  if (!tokenData.refresh_token) {
    throw new Error('Spotify não retornou refresh_token.');
  }

  let spotifyUserId: string | null = null;
  let displayName: string | null = null;
  try {
    const profileRes = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (profileRes.ok) {
      const profile = (await profileRes.json()) as {
        id?: string;
        display_name?: string;
      };
      spotifyUserId = profile.id ?? null;
      displayName = profile.display_name ?? null;
    }
  } catch {
    // Non-blocking profile fetch
  }

  const encryptedRefresh = encryptSpotifyRefreshToken(tokenData.refresh_token);
  await pool.query(
    `INSERT INTO spotify_connections (user_id, spotify_user_id, display_name, refresh_token_enc, scope)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id)
     DO UPDATE SET spotify_user_id = EXCLUDED.spotify_user_id,
                   display_name = EXCLUDED.display_name,
                   refresh_token_enc = EXCLUDED.refresh_token_enc,
                   scope = EXCLUDED.scope,
                   updated_at = NOW()`,
    [userId, spotifyUserId, displayName, encryptedRefresh, tokenData.scope ?? null]
  );
}

export async function disconnectSpotifyForUser(userId: string): Promise<void> {
  await pool.query(`DELETE FROM spotify_connections WHERE user_id = $1`, [userId]);
}

export async function getSpotifyStatusForUser(
  userId: string
): Promise<SpotifyStatusResponse> {
  const configured = isSpotifyConfigured();
  const res = await pool.query<SpotifyConnectionRow>(
    `SELECT user_id, spotify_user_id, display_name, refresh_token_enc, scope
     FROM spotify_connections
     WHERE user_id = $1`,
    [userId]
  );
  const connection = res.rows[0];

  if (!configured) {
    return {
      configured: false,
      connected: false,
      display_name: null,
      now_playing: null,
      playlists: [],
      fallback_message:
        'Integração Spotify não configurada no servidor. Defina SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET e SPOTIFY_REDIRECT_URI.',
    };
  }

  if (!connection) {
    return {
      configured: true,
      connected: false,
      display_name: null,
      now_playing: null,
      playlists: [],
      fallback_message:
        'Conecte sua conta Spotify para visualizar a faixa atual e suas playlists.',
    };
  }

  try {
    const refreshToken = decryptSpotifyRefreshToken(connection.refresh_token_enc);
    const refreshed = await exchangeSpotifyToken(
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      })
    );

    if (refreshed.refresh_token) {
      await pool.query(
        `UPDATE spotify_connections SET refresh_token_enc = $1, updated_at = NOW() WHERE user_id = $2`,
        [encryptSpotifyRefreshToken(refreshed.refresh_token), userId]
      );
    }

    const headers = { Authorization: `Bearer ${refreshed.access_token}` };
    let nowPlaying: SpotifyNowPlaying | null = null;
    let playlists: SpotifyPlaylistSummary[] = [];

    const [playerRes, plRes] = await Promise.all([
      fetch('https://api.spotify.com/v1/me/player', {
        headers,
        signal: AbortSignal.timeout(5000),
      }),
      fetch('https://api.spotify.com/v1/me/playlists?limit=6', {
        headers,
        signal: AbortSignal.timeout(5000),
      }),
    ]);

    if (playerRes.status === 200) {
      const np = (await playerRes.json()) as {
        is_playing?: boolean;
        progress_ms?: number;
        shuffle_state?: boolean;
        repeat_state?: 'off' | 'track' | 'context';
        device?: { name?: string };
        item?: {
          name?: string;
          duration_ms?: number;
          artists?: Array<{ name?: string }>;
          album?: { name?: string; images?: Array<{ url?: string }> };
          external_urls?: { spotify?: string };
        };
      };
      if (np.item?.name) {
        nowPlaying = {
          is_playing: Boolean(np.is_playing),
          track_name: np.item.name,
          artist_name:
            np.item.artists
              ?.map((a) => a.name)
              .filter(Boolean)
              .join(', ') || 'Artista',
          album_name: np.item.album?.name || '',
          cover_url: np.item.album?.images?.[0]?.url ?? null,
          track_url: np.item.external_urls?.spotify ?? null,
          progress_ms: Math.max(0, Number(np.progress_ms ?? 0)),
          duration_ms: Math.max(0, Number(np.item.duration_ms ?? 0)),
          shuffle_state: Boolean(np.shuffle_state),
          repeat_state: np.repeat_state ?? 'off',
          device_name: np.device?.name ?? null,
        };
      }
    }

    if (plRes.ok) {
      const pl = (await plRes.json()) as {
        items?: Array<{
          id?: string;
          name?: string;
          uri?: string;
          tracks?: { total?: number };
          images?: Array<{ url?: string }>;
          external_urls?: { spotify?: string };
        }>;
      };
      playlists = (pl.items ?? [])
        .filter(
          (item): item is Required<Pick<typeof item, 'id' | 'name'>> & typeof item =>
            Boolean(item.id && item.name)
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          tracks_total: item.tracks?.total ?? 0,
          cover_url: item.images?.[0]?.url ?? null,
          external_url: item.external_urls?.spotify ?? null,
          uri: item.uri ?? null,
        }));
    }

    return {
      configured: true,
      connected: true,
      display_name: connection.display_name,
      now_playing: nowPlaying,
      playlists,
      fallback_message: nowPlaying
        ? null
        : 'Nenhuma faixa tocando no Spotify neste momento.',
    };
  } catch {
    return {
      configured: true,
      connected: true,
      display_name: connection.display_name,
      now_playing: null,
      playlists: [],
      fallback_message:
        'Não foi possível consultar o Spotify agora. Tente novamente ou reconecte sua conta.',
    };
  }
}

export class SpotifyControlError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'SpotifyControlError';
  }
}

export type SpotifyControlPayload =
  | { action: 'play'; context_uri?: string }
  | { action: 'pause' }
  | { action: 'next' }
  | { action: 'previous' }
  | { action: 'seek'; position_ms: number }
  | { action: 'shuffle'; state: boolean }
  | { action: 'repeat'; state: 'off' | 'track' | 'context' };

export async function controlSpotifyPlaybackForUser(
  userId: string,
  payload: SpotifyControlPayload
): Promise<void> {
  if (!isSpotifyConfigured()) {
    throw new SpotifyControlError(503, 'Integração Spotify não configurada no servidor.');
  }

  const res = await pool.query<SpotifyConnectionRow>(
    `SELECT user_id, spotify_user_id, display_name, refresh_token_enc, scope
     FROM spotify_connections
     WHERE user_id = $1`,
    [userId]
  );
  const connection = res.rows[0];
  if (!connection) {
    throw new SpotifyControlError(400, 'Conecte sua conta Spotify primeiro.');
  }

  const refreshToken = decryptSpotifyRefreshToken(connection.refresh_token_enc);
  const refreshed = await exchangeSpotifyToken(
    new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    })
  );

  const headers: Record<string, string> = {
    Authorization: `Bearer ${refreshed.access_token}`,
  };

  let endpoint = '';
  let method: 'PUT' | 'POST' = 'PUT';
  let body: string | undefined;

  switch (payload.action) {
    case 'play':
      endpoint = 'https://api.spotify.com/v1/me/player/play';
      method = 'PUT';
      if (payload.context_uri) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({ context_uri: payload.context_uri });
      }
      break;
    case 'pause':
      endpoint = 'https://api.spotify.com/v1/me/player/pause';
      method = 'PUT';
      break;
    case 'next':
      endpoint = 'https://api.spotify.com/v1/me/player/next';
      method = 'POST';
      break;
    case 'previous':
      endpoint = 'https://api.spotify.com/v1/me/player/previous';
      method = 'POST';
      break;
    case 'seek':
      endpoint = `https://api.spotify.com/v1/me/player/seek?position_ms=${Math.max(0, Math.trunc(payload.position_ms))}`;
      method = 'PUT';
      break;
    case 'shuffle':
      endpoint = `https://api.spotify.com/v1/me/player/shuffle?state=${payload.state ? 'true' : 'false'}`;
      method = 'PUT';
      break;
    case 'repeat':
      endpoint = `https://api.spotify.com/v1/me/player/repeat?state=${payload.state}`;
      method = 'PUT';
      break;
  }

  const ctrlRes = await fetch(endpoint, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(5000),
  });

  if (ctrlRes.ok || ctrlRes.status === 204) {
    return;
  }

  if (ctrlRes.status === 404) {
    throw new SpotifyControlError(
      404,
      'Nenhum dispositivo Spotify ativo. Abra o Spotify em algum aparelho e tente novamente.'
    );
  }
  if (ctrlRes.status === 403) {
    throw new SpotifyControlError(
      403,
      'Permissão insuficiente ou conta sem Spotify Premium. Desconecte e reconecte o Spotify para liberar os controles.'
    );
  }
  throw new SpotifyControlError(
    502,
    'Não foi possível enviar o comando ao Spotify agora.'
  );
}
