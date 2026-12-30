-- V3: Productivity (tasks status/tag), Finance (bills payable/receivable),
-- Health (sleep tracking), and illustrative images on workouts & meals.

ALTER TABLE urgent_tasks
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'in_progress', 'done')),
  ADD COLUMN IF NOT EXISTS tag TEXT;

UPDATE urgent_tasks
SET status = 'done'
WHERE completed_at IS NOT NULL AND status = 'todo';

CREATE INDEX IF NOT EXISTS idx_urgent_tasks_user_status_due
  ON urgent_tasks (user_id, status, due_date);

ALTER TABLE finance_bills
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'payable'
    CHECK (kind IN ('payable', 'receivable'));

CREATE INDEX IF NOT EXISTS idx_finance_bills_user_kind_due
  ON finance_bills (user_id, kind, due_date);

ALTER TABLE daily_health_logs
  ADD COLUMN IF NOT EXISTS sleep_minutes INTEGER NOT NULL DEFAULT 0
    CHECK (sleep_minutes >= 0 AND sleep_minutes <= 1440),
  ADD COLUMN IF NOT EXISTS sleep_goal_minutes INTEGER NOT NULL DEFAULT 480
    CHECK (sleep_goal_minutes >= 60 AND sleep_goal_minutes <= 1440);

ALTER TABLE workout_logs
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE meal_entries
  ADD COLUMN IF NOT EXISTS image_url TEXT;
