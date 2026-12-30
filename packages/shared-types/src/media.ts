export type MediaKind = 'movie' | 'game';
export type MediaStatus = 'backlog' | 'in_progress' | 'completed' | 'dropped';

export interface MediaItem {
  id: string;
  user_id: string;
  kind: MediaKind;
  title: string;
  subtitle: string | null;
  status: MediaStatus;
  progress_current: number;
  progress_total: number;
  progress_unit: string;
  rating: number | null;
  cover_image_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateMediaItemRequest {
  kind: MediaKind;
  title: string;
  subtitle?: string | null;
  status?: MediaStatus;
  progress_current?: number;
  progress_total?: number;
  progress_unit?: string;
  rating?: number | null;
  cover_image_url?: string | null;
  notes?: string | null;
}

export interface UpdateMediaItemRequest {
  title?: string;
  subtitle?: string | null;
  status?: MediaStatus;
  progress_current?: number;
  progress_total?: number;
  progress_unit?: string;
  rating?: number | null;
  cover_image_url?: string | null;
  notes?: string | null;
}
