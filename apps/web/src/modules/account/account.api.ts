import type { UserDataExport } from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

async function request<T>(
  path: string,
  options: RequestInit & { token: string }
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  reqHeaders.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | { message?: string }
    | null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.message ?? `Erro na requisição (${response.status})`
    );
  }

  return payload as T;
}

export function exportMyDataApi(token: string): Promise<UserDataExport> {
  return request<UserDataExport>('/me/export', { method: 'GET', token });
}

export function deleteMyAccountApi(token: string): Promise<void> {
  return request<void>('/me', { method: 'DELETE', token });
}
