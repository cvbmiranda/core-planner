import type { AuthResponse } from '@core-planner/shared-types';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

const CSRF_HEADER_NAME = 'X-Requested-With';
const CSRF_HEADER_VALUE = 'CorePlanner';
const AUTH_CHANNEL_NAME = 'core-planner-auth';
const REFRESH_LOCK_NAME = 'core-planner-auth-refresh';
const RECENT_REFRESH_WINDOW_MS = 5_000;

type AuthBroadcastMessage =
  | { type: 'refreshed'; session: AuthResponse; at: number }
  | { type: 'logout'; at: number };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let inMemoryAccessToken: string | null = null;
let lastRefreshedSession: AuthResponse | null = null;
let lastRefreshedAt = 0;
let inFlightRefresh: Promise<AuthResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;
let onSessionRefreshed: ((session: AuthResponse) => void) | null = null;

function createAuthChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  try {
    return new BroadcastChannel(AUTH_CHANNEL_NAME);
  } catch {
    return null;
  }
}

const authChannel = createAuthChannel();

if (authChannel) {
  authChannel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'refreshed' && msg.session?.token) {
      lastRefreshedSession = msg.session;
      lastRefreshedAt = msg.at;
      setAccessToken(msg.session.token);
      onSessionRefreshed?.(msg.session);
    } else if (msg.type === 'logout') {
      lastRefreshedSession = null;
      lastRefreshedAt = 0;
      clearAccessToken();
      onSessionExpired?.();
    }
  };
}

function postAuthBroadcast(message: AuthBroadcastMessage): void {
  try {
    authChannel?.postMessage(message);
  } catch {
    // Ignore broadcast failures on unsupported or closing contexts
  }
}

export function broadcastSessionLogout(): void {
  lastRefreshedSession = null;
  lastRefreshedAt = 0;
  postAuthBroadcast({ type: 'logout', at: Date.now() });
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
}

export function setSessionHandlers(handlers: {
  onExpired: () => void;
  onRefreshed?: (session: AuthResponse) => void;
}): void {
  onSessionExpired = handlers.onExpired;
  onSessionRefreshed = handlers.onRefreshed ?? null;
}

async function performRefreshNetworkCall(): Promise<AuthResponse | null> {
  // If another tab just finished refreshing while we waited for the lock, reuse it
  if (
    lastRefreshedSession &&
    Date.now() - lastRefreshedAt < RECENT_REFRESH_WINDOW_MS &&
    inMemoryAccessToken === lastRefreshedSession.token
  ) {
    return lastRefreshedSession;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
    });

    if (!response.ok) {
      clearAccessToken();
      lastRefreshedSession = null;
      lastRefreshedAt = 0;
      return null;
    }

    const data = (await response.json()) as AuthResponse;
    const now = Date.now();
    lastRefreshedSession = data;
    lastRefreshedAt = now;
    setAccessToken(data.token);
    onSessionRefreshed?.(data);
    postAuthBroadcast({ type: 'refreshed', session: data, at: now });
    return data;
  } catch {
    clearAccessToken();
    return null;
  }
}

async function runWithCrossTabRefreshLock(): Promise<AuthResponse | null> {
  const locks =
    typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null;

  if (!locks) {
    return performRefreshNetworkCall();
  }

  try {
    return await locks.request(REFRESH_LOCK_NAME, async () =>
      performRefreshNetworkCall()
    );
  } catch {
    return performRefreshNetworkCall();
  }
}

/**
 * Performs a single deduplicated POST /auth/refresh using the httpOnly cookie.
 * Concurrent callers within the same tab share `inFlightRefresh`, and concurrent
 * tabs are serialized via Web Locks + BroadcastChannel to prevent false reuse
 * detection when multiple tabs refresh simultaneously.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = runWithCrossTabRefreshLock().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

export async function logoutServerSession(): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
      },
    });
  } finally {
    clearAccessToken();
    broadcastSessionLogout();
  }
}

interface ApiRequestOptions extends RequestInit {
  /** Whether to attach Authorization Bearer token and retry once on 401. Defaults to true. */
  auth?: boolean;
  /** Optional legacy token parameter; in-memory token takes precedence if present. */
  token?: string | null;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
  hasRetried = false
): Promise<T> {
  const { auth = true, token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  reqHeaders.set(CSRF_HEADER_NAME, CSRF_HEADER_VALUE);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  const effectiveToken = inMemoryAccessToken ?? token ?? null;
  if (auth && effectiveToken) {
    reqHeaders.set('Authorization', `Bearer ${effectiveToken}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: reqHeaders,
  });

  if (response.status === 401 && auth && !hasRetried) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest<T>(path, options, true);
    }
    onSessionExpired?.();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as {
    message?: string;
  } | null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.message ?? `Erro na requisição (${response.status})`
    );
  }

  return payload as T;
}
