ALTER TABLE spirituality_settings
  ADD COLUMN IF NOT EXISTS focus_theme VARCHAR(80) NULL,
  ADD COLUMN IF NOT EXISTS preferred_time VARCHAR(5) NULL;

ALTER TABLE spirituality_entries
  ADD COLUMN IF NOT EXISTS intention TEXT NULL,
  ADD COLUMN IF NOT EXISTS action_step TEXT NULL;
