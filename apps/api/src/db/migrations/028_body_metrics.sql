CREATE TABLE IF NOT EXISTS body_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  height_cm INTEGER NULL CHECK (height_cm >= 80 AND height_cm <= 250),
  target_weight_kg NUMERIC(5,2) NULL CHECK (target_weight_kg >= 25 AND target_weight_kg <= 350),
  goal_type VARCHAR(20) NOT NULL DEFAULT 'maintain' CHECK (goal_type IN ('lose', 'gain', 'maintain')),
  body_frame VARCHAR(20) NOT NULL DEFAULT 'neutral' CHECK (body_frame IN ('masculine', 'feminine', 'neutral')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS body_metric_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recorded_date DATE NOT NULL,
  weight_kg NUMERIC(5,2) NOT NULL CHECK (weight_kg >= 25 AND weight_kg <= 350),
  body_fat_pct NUMERIC(4,1) NULL CHECK (body_fat_pct >= 2 AND body_fat_pct <= 70),
  waist_cm NUMERIC(5,1) NULL CHECK (waist_cm >= 30 AND waist_cm <= 250),
  chest_cm NUMERIC(5,1) NULL CHECK (chest_cm >= 40 AND chest_cm <= 250),
  arm_cm NUMERIC(4,1) NULL CHECK (arm_cm >= 15 AND arm_cm <= 90),
  photo_url TEXT NULL,
  notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_body_metric_logs_user_date
  ON body_metric_logs (user_id, recorded_date DESC, created_at DESC);
