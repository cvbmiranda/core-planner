CREATE TABLE IF NOT EXISTS workout_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  performed_date DATE NOT NULL,
  exercise TEXT NOT NULL,
  sets INTEGER NOT NULL CHECK (sets > 0 AND sets <= 100),
  reps INTEGER NOT NULL CHECK (reps > 0 AND reps <= 1000),
  load_kg NUMERIC(6, 2) CHECK (load_kg IS NULL OR load_kg >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_logs_user_date
  ON workout_logs (user_id, performed_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS fasting_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_hours INTEGER NOT NULL CHECK (target_hours BETWEEN 1 AND 72),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE INDEX IF NOT EXISTS idx_fasting_sessions_user_started
  ON fasting_sessions (user_id, started_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fasting_sessions_one_active_per_user
  ON fasting_sessions (user_id)
  WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS daily_health_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  water_ml INTEGER NOT NULL DEFAULT 0 CHECK (water_ml >= 0 AND water_ml <= 20000),
  water_goal_ml INTEGER NOT NULL DEFAULT 2000 CHECK (water_goal_ml > 0 AND water_goal_ml <= 20000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_health_logs_user_date
  ON daily_health_logs (user_id, log_date DESC);

CREATE TABLE IF NOT EXISTS medication_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT,
  schedule_time TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_medication_items_user_active
  ON medication_items (user_id, active, created_at DESC);

CREATE TABLE IF NOT EXISTS medication_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medication_id UUID NOT NULL REFERENCES medication_items(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  taken BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (medication_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_medication_logs_user_date
  ON medication_logs (user_id, log_date DESC);

ALTER TABLE personal_notes
  DROP CONSTRAINT IF EXISTS personal_notes_kind_check;

ALTER TABLE personal_notes
  ADD CONSTRAINT personal_notes_kind_check
  CHECK (kind IN ('motivation', 'affirmation', 'strength', 'weakness', 'gratitude'));
