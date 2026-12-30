import type {
  CreateMediaItemRequest,
  MediaItem,
  MediaKind,
  UpdateMediaItemRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchMediaItems(
  token: string,
  kind: MediaKind
): Promise<MediaItem[]> {
  const params = new URLSearchParams({ kind });
  const data = await apiRequest<{ items: MediaItem[] }>(`/media?${params.toString()}`, {
    token,
  });
  return data.items;
}

export async function createMediaItemApi(
  token: string,
  input: CreateMediaItemRequest
): Promise<MediaItem> {
  const data = await apiRequest<{ item: MediaItem }>('/media', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function updateMediaItemApi(
  token: string,
  itemId: string,
  input: UpdateMediaItemRequest
): Promise<MediaItem> {
  const data = await apiRequest<{ item: MediaItem }>(`/media/${itemId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function deleteMediaItemApi(token: string, itemId: string): Promise<void> {
  await apiRequest<void>(`/media/${itemId}`, {
    method: 'DELETE',
    token,
  });
}
