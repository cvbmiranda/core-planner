CREATE TABLE IF NOT EXISTS study_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  category VARCHAR(60) NULL,
  target_minutes INTEGER NOT NULL DEFAULT 600 CHECK (target_minutes >= 15 AND target_minutes <= 100000),
  logged_minutes INTEGER NOT NULL DEFAULT 0 CHECK (logged_minutes >= 0),
  weekly_goal_minutes INTEGER NOT NULL DEFAULT 180 CHECK (weekly_goal_minutes >= 15 AND weekly_goal_minutes <= 10080),
  deadline DATE NULL,
  notes TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_goals_user_status
  ON study_goals (user_id, status, updated_at DESC);
