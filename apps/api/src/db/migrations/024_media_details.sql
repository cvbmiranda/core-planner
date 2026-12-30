ALTER TABLE media_items
  ADD COLUMN IF NOT EXISTS season_number INTEGER NULL CHECK (season_number IS NULL OR season_number >= 1),
  ADD COLUMN IF NOT EXISTS episode_number INTEGER NULL CHECK (episode_number IS NULL OR episode_number >= 0),
  ADD COLUMN IF NOT EXISTS episode_minutes INTEGER NULL CHECK (episode_minutes IS NULL OR episode_minutes >= 0);
