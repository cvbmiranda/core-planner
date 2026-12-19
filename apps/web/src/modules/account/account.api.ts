import type { UserDataExport } from '@core-planner/shared-types';
import { apiRequest, setAccessToken } from '../../shared/api/http';

export function exportMyDataApi(token: string): Promise<UserDataExport> {
  return apiRequest<UserDataExport>('/me/export', { method: 'GET', token });
}

export async function changeMyPasswordApi(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<string> {
  const data = await apiRequest<{ token: string }>('/me/password', {
    method: 'POST',
    token,
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
  setAccessToken(data.token);
  return data.token;
}

export function deleteMyAccountApi(token: string, password: string): Promise<void> {
  return apiRequest<void>('/me', {
    method: 'DELETE',
    token,
    body: JSON.stringify({ password }),
  });
}

export function logoutAllSessionsApi(token: string): Promise<void> {
  return apiRequest<void>('/auth/logout-all', {
    method: 'POST',
    token,
  });
}
