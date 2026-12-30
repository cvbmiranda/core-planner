import type {
  CreateLanguageEntryRequest,
  CreateLanguageProfileRequest,
  CreateSpiritualityEntryRequest,
  LanguageEntry,
  LanguageProfile,
  SpiritualityDailyPassage,
  SpiritualityEntry,
  SpiritualitySettings,
  TranslateLanguageRequest,
  TranslateLanguageResponse,
  UpdateLanguageProfileRequest,
  UpdateSpiritualitySettingsRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchLanguageProfiles(token: string): Promise<LanguageProfile[]> {
  const data = await apiRequest<{ profiles: LanguageProfile[] }>('/languages/profiles', {
    token,
  });
  return data.profiles;
}

export async function createLanguageProfileApi(
  token: string,
  input: CreateLanguageProfileRequest
): Promise<LanguageProfile> {
  const data = await apiRequest<{ profile: LanguageProfile }>('/languages/profiles', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.profile;
}

export async function deleteLanguageProfileApi(
  token: string,
  profileId: string
): Promise<void> {
  await apiRequest<void>(`/languages/profiles/${profileId}`, {
    method: 'DELETE',
    token,
  });
}

export async function updateLanguageProfileApi(
  token: string,
  profileId: string,
  input: UpdateLanguageProfileRequest
): Promise<LanguageProfile> {
  const data = await apiRequest<{ profile: LanguageProfile }>(
    `/languages/profiles/${profileId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.profile;
}

export async function translateLanguageApi(
  token: string,
  input: TranslateLanguageRequest
): Promise<TranslateLanguageResponse> {
  return apiRequest<TranslateLanguageResponse>('/languages/translate', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
}

export async function fetchLanguageEntries(
  token: string,
  profileId?: string
): Promise<LanguageEntry[]> {
  const query = profileId ? `?${new URLSearchParams({ profileId }).toString()}` : '';
  const data = await apiRequest<{ entries: LanguageEntry[] }>(
    `/languages/entries${query}`,
    { token }
  );
  return data.entries;
}

export async function createLanguageEntryApi(
  token: string,
  input: CreateLanguageEntryRequest
): Promise<LanguageEntry> {
  const data = await apiRequest<{ entry: LanguageEntry }>('/languages/entries', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.entry;
}

export async function deleteLanguageEntryApi(
  token: string,
  entryId: string
): Promise<void> {
  await apiRequest<void>(`/languages/entries/${entryId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchSpiritualitySettings(
  token: string
): Promise<SpiritualitySettings> {
  const data = await apiRequest<{ settings: SpiritualitySettings }>(
    '/spirituality/settings',
    { token }
  );
  return data.settings;
}

export async function updateSpiritualitySettingsApi(
  token: string,
  input: UpdateSpiritualitySettingsRequest
): Promise<SpiritualitySettings> {
  const data = await apiRequest<{ settings: SpiritualitySettings }>(
    '/spirituality/settings',
    {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.settings;
}

export async function fetchSpiritualityDaily(
  token: string,
  date: string
): Promise<SpiritualityDailyPassage> {
  const query = new URLSearchParams({ date }).toString();
  const data = await apiRequest<{ daily: SpiritualityDailyPassage }>(
    `/spirituality/daily?${query}`,
    { token }
  );
  return data.daily;
}

export async function fetchSpiritualityEntries(
  token: string
): Promise<SpiritualityEntry[]> {
  const data = await apiRequest<{ entries: SpiritualityEntry[] }>(
    '/spirituality/entries',
    { token }
  );
  return data.entries;
}

export async function createSpiritualityEntryApi(
  token: string,
  input: CreateSpiritualityEntryRequest
): Promise<SpiritualityEntry> {
  const data = await apiRequest<{ entry: SpiritualityEntry }>('/spirituality/entries', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.entry;
}

export async function deleteSpiritualityEntryApi(
  token: string,
  entryId: string
): Promise<void> {
  await apiRequest<void>(`/spirituality/entries/${entryId}`, {
    method: 'DELETE',
    token,
  });
}
