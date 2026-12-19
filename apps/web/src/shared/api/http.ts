import type { AuthResponse } from '@core-planner/shared-types';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

const CSRF_HEADER_NAME = 'X-Requested-With';
const CSRF_HEADER_VALUE = 'CorePlanner';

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
let inFlightRefresh: Promise<AuthResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;
let onSessionRefreshed: ((session: AuthResponse) => void) | null = null;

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

/**
 * Performs a single deduplicated POST /auth/refresh using the httpOnly cookie.
 * Concurrent callers (including React 19 StrictMode double-mount or parallel 401s)
 * share the same in-flight promise to avoid false reuse detection.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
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
        return null;
      }

      const data = (await response.json()) as AuthResponse;
      setAccessToken(data.token);
      onSessionRefreshed?.(data);
      return data;
    } catch {
      clearAccessToken();
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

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
