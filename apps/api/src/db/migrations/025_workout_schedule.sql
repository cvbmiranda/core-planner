CREATE TABLE IF NOT EXISTS workout_schedules (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  days_mask INTEGER NOT NULL DEFAULT 0 CHECK (days_mask >= 0 AND days_mask <= 127),
  scheduled_time VARCHAR(5) NOT NULL DEFAULT '07:00',
  day_splits JSONB NOT NULL DEFAULT '{}'::jsonb,
  linked_habit_id UUID NULL REFERENCES habits(id) ON DELETE SET NULL,
  sync_habit BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
