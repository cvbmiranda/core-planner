import type {
  NewsFeedResponse,
  NewsTopic,
  SpotifyStatusResponse,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchSpotifyStatus(token: string): Promise<SpotifyStatusResponse> {
  const data = await apiRequest<{ spotify: SpotifyStatusResponse }>(
    '/integrations/spotify/status',
    { token }
  );
  return data.spotify;
}

export async function fetchSpotifyAuthUrl(token: string): Promise<string> {
  const data = await apiRequest<{ url: string }>('/integrations/spotify/auth-url', {
    token,
  });
  return data.url;
}

export async function disconnectSpotifyApi(token: string): Promise<void> {
  await apiRequest<void>('/integrations/spotify', {
    method: 'DELETE',
    token,
  });
}

export async function fetchNewsFeed(token: string): Promise<NewsFeedResponse> {
  const data = await apiRequest<{ feed: NewsFeedResponse }>('/integrations/news', {
    token,
  });
  return data.feed;
}

export async function saveNewsTopicsApi(
  token: string,
  topics: NewsTopic[]
): Promise<NewsTopic[]> {
  const data = await apiRequest<{ topics: NewsTopic[] }>(
    '/integrations/news/preferences',
    {
      method: 'PUT',
      token,
      body: JSON.stringify({ topics }),
    }
  );
  return data.topics;
}
