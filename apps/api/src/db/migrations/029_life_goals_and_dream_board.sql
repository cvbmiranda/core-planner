-- Migration 029: Life goals linked to habits/reading with subtasks + optional dream board

CREATE TABLE IF NOT EXISTS life_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(140) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'pessoal',
  target_date DATE NULL,
  linked_habit_id UUID NULL REFERENCES habits(id) ON DELETE SET NULL,
  linked_book_id UUID NULL REFERENCES books(id) ON DELETE SET NULL,
  target_count INTEGER NOT NULL DEFAULT 10 CHECK (target_count >= 1 AND target_count <= 10000),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_life_goals_user_status
  ON life_goals (user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS life_goal_subtasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES life_goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_life_goal_subtasks_goal
  ON life_goal_subtasks (user_id, goal_id, created_at ASC);

CREATE TABLE IF NOT EXISTS dream_board_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(120) NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'vida',
  note TEXT NULL,
  image_url TEXT NULL,
  target_year INTEGER NULL CHECK (target_year IS NULL OR (target_year >= 2024 AND target_year <= 2100)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dream_board_items_user
  ON dream_board_items (user_id, created_at DESC);
