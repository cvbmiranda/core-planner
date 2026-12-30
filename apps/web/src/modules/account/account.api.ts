import type { UserDataExport, UserPreferences } from '@core-planner/shared-types';
import {
  apiRequest,
  broadcastSessionLogout,
  setAccessToken,
} from '../../shared/api/http';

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

export async function deleteMyAccountApi(token: string, password: string): Promise<void> {
  await apiRequest<void>('/me', {
    method: 'DELETE',
    token,
    body: JSON.stringify({ password }),
  });
  broadcastSessionLogout();
}

export async function logoutAllSessionsApi(token: string): Promise<void> {
  await apiRequest<void>('/auth/logout-all', {
    method: 'POST',
    token,
  });
  broadcastSessionLogout();
}

export async function setFinanceVaultPinApi(
  token: string,
  pin: string,
  currentPin?: string
): Promise<UserPreferences> {
  const data = await apiRequest<{ preferences: UserPreferences }>('/me/finance-vault', {
    method: 'PUT',
    token,
    body: JSON.stringify({
      pin,
      ...(currentPin ? { current_pin: currentPin } : {}),
    }),
  });
  return data.preferences;
}

export function verifyFinanceVaultPinApi(
  token: string,
  pin: string
): Promise<{ unlocked: boolean }> {
  return apiRequest<{ unlocked: boolean }>('/me/finance-vault/verify', {
    method: 'POST',
    token,
    body: JSON.stringify({ pin }),
  });
}

export async function disableFinanceVaultPinApi(
  token: string,
  pin: string
): Promise<UserPreferences> {
  const data = await apiRequest<{ preferences: UserPreferences }>('/me/finance-vault', {
    method: 'DELETE',
    token,
    body: JSON.stringify({ pin }),
  });
  return data.preferences;
}
