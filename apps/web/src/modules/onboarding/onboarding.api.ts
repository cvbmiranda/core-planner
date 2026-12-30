import type {
  AccentColor,
  UpdateUserPreferencesRequest,
  UserPreferences,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';
import { invalidateCachePrefix, setCached } from '../../shared/cache/memoryCache';
import { setActiveTimeZone } from '../../shared/utils/date';

export const PREFERENCES_CACHE_KEY = 'preferences:me';

export function applyAccentColor(accent: AccentColor | null | undefined): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.accent = accent ?? 'indigo';
}

export function invalidatePreferenceAndDateCaches(): void {
  invalidateCachePrefix('preferences:');
  invalidateCachePrefix('dashboard:');
  invalidateCachePrefix('habits:');
  invalidateCachePrefix('focus:');
  invalidateCachePrefix('finance:');
  invalidateCachePrefix('reading:');
  invalidateCachePrefix('meals:');
  invalidateCachePrefix('wellness:');
  invalidateCachePrefix('personal:');
  invalidateCachePrefix('automation:');
}

export async function fetchMyPreferencesApi(token: string): Promise<UserPreferences> {
  const data = await apiRequest<{ preferences: UserPreferences }>('/me/preferences', {
    method: 'GET',
    token,
  });
  setActiveTimeZone(data.preferences.timezone);
  applyAccentColor(data.preferences.accent_color);
  setCached(PREFERENCES_CACHE_KEY, data.preferences);
  return data.preferences;
}

export async function updateMyPreferencesApi(
  token: string,
  input: UpdateUserPreferencesRequest
): Promise<UserPreferences> {
  const data = await apiRequest<{ preferences: UserPreferences }>('/me/preferences', {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  invalidatePreferenceAndDateCaches();
  setActiveTimeZone(data.preferences.timezone);
  applyAccentColor(data.preferences.accent_color);
  setCached(PREFERENCES_CACHE_KEY, data.preferences);
  return data.preferences;
}
