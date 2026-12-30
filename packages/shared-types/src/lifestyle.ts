export type LanguageEntryKind = 'practice' | 'vocab' | 'note';

export interface LanguageProfile {
  id: string;
  user_id: string;
  language_name: string;
  level: string;
  daily_goal_minutes: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateLanguageProfileRequest {
  language_name: string;
  level?: string;
  daily_goal_minutes?: number;
}

export interface UpdateLanguageProfileRequest {
  language_name?: string;
  level?: string;
  daily_goal_minutes?: number;
}

export interface TranslateLanguageRequest {
  text: string;
  source_lang: string;
  target_lang: string;
}

export interface TranslateLanguageResponse {
  translated_text: string;
  source_lang: string;
  target_lang: string;
  matches: Array<{ source: string; target: string }>;
}

export interface LanguageEntry {
  id: string;
  user_id: string;
  profile_id: string;
  kind: LanguageEntryKind;
  /** YYYY-MM-DD */
  entry_date: string;
  minutes: number;
  term: string | null;
  translation: string | null;
  notes: string | null;
  created_at: string;
}

export interface CreateLanguageEntryRequest {
  profile_id: string;
  kind: LanguageEntryKind;
  entry_date: string;
  minutes?: number;
  term?: string | null;
  translation?: string | null;
  notes?: string | null;
}

export type SpiritualityTradition =
  'christian' | 'islamic' | 'jewish' | 'buddhist' | 'spiritist' | 'stoic' | 'universal';

export interface SpiritualitySettings {
  tradition: SpiritualityTradition;
  configured: boolean;
  focus_theme: string | null;
  preferred_time: string | null;
  updated_at: string;
}

export interface UpdateSpiritualitySettingsRequest {
  tradition: SpiritualityTradition;
  focus_theme?: string | null;
  preferred_time?: string | null;
}

export interface SpiritualityDailyPassage {
  date: string;
  tradition: SpiritualityTradition;
  reference: string;
  passage: string;
  prompt: string;
}

export interface SpiritualityEntry {
  id: string;
  user_id: string;
  /** YYYY-MM-DD */
  entry_date: string;
  reference: string;
  passage: string;
  reflection: string | null;
  intention: string | null;
  action_step: string | null;
  created_at: string;
}

export interface CreateSpiritualityEntryRequest {
  entry_date: string;
  reference: string;
  passage: string;
  reflection?: string | null;
  intention?: string | null;
  action_step?: string | null;
}

export interface SpotifyNowPlaying {
  is_playing: boolean;
  track_name: string;
  artist_name: string;
  album_name: string;
  cover_url: string | null;
  track_url: string | null;
  progress_ms: number;
  duration_ms: number;
  shuffle_state?: boolean;
  repeat_state?: 'off' | 'track' | 'context';
  device_name?: string | null;
}

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  tracks_total: number;
  cover_url: string | null;
  external_url: string | null;
  uri?: string | null;
}

export interface SpotifyStatusResponse {
  configured: boolean;
  connected: boolean;
  display_name: string | null;
  now_playing: SpotifyNowPlaying | null;
  playlists: SpotifyPlaylistSummary[];
  fallback_message: string | null;
}

export type NewsTopic =
  | 'tecnologia'
  | 'financas'
  | 'saude'
  | 'ciencia'
  | 'esportes'
  | 'cultura'
  | 'mundo'
  | 'negocios';

export interface NewsArticleItem {
  title: string;
  source: string;
  url: string;
  published_at: string;
  topic: NewsTopic;
}

export interface DailyTrendItem {
  title: string;
  topic: NewsTopic;
  summary: string;
}

export interface NewsFeedResponse {
  topics: NewsTopic[];
  articles: NewsArticleItem[];
  trends: DailyTrendItem[];
  source_mode: 'live' | 'fallback';
  cached_at: string;
}
