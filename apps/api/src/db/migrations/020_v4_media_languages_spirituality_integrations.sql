-- V4: Media (movies & games), Languages, Spirituality, Spotify OAuth & News preferences.

CREATE TABLE IF NOT EXISTS media_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('movie', 'game')),
  title TEXT NOT NULL,
  subtitle TEXT,
  status TEXT NOT NULL DEFAULT 'backlog'
    CHECK (status IN ('backlog', 'in_progress', 'completed', 'dropped')),
  progress_current INTEGER NOT NULL DEFAULT 0 CHECK (progress_current >= 0),
  progress_total INTEGER NOT NULL DEFAULT 100 CHECK (progress_total >= 1),
  progress_unit TEXT NOT NULL DEFAULT 'min',
  rating SMALLINT CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  cover_image_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_items_user_kind_status
  ON media_items (user_id, kind, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS language_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language_name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'A1',
  daily_goal_minutes INTEGER NOT NULL DEFAULT 20
    CHECK (daily_goal_minutes >= 5 AND daily_goal_minutes <= 600),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_language_profiles_user
  ON language_profiles (user_id, active DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS language_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES language_profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('practice', 'vocab', 'note')),
  entry_date DATE NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0 CHECK (minutes >= 0 AND minutes <= 1440),
  term TEXT,
  translation TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_language_entries_user_profile_date
  ON language_entries (user_id, profile_id, entry_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS spirituality_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tradition TEXT NOT NULL DEFAULT 'universal'
    CHECK (tradition IN ('christian', 'islamic', 'jewish', 'buddhist', 'spiritist', 'stoic', 'universal')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spirituality_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  reference TEXT NOT NULL,
  passage TEXT NOT NULL,
  reflection TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spirituality_entries_user_date
  ON spirituality_entries (user_id, entry_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS spotify_connections (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  spotify_user_id TEXT,
  display_name TEXT,
  refresh_token_enc TEXT NOT NULL,
  scope TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS news_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  topics TEXT[] NOT NULL DEFAULT ARRAY['tecnologia', 'financas', 'saude']::TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
