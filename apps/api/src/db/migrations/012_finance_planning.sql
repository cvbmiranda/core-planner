CREATE TABLE IF NOT EXISTS finance_category_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  monthly_limit_cents BIGINT NOT NULL CHECK (monthly_limit_cents > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_finance_category_limits_user_category
  ON finance_category_limits (user_id, category);

CREATE TABLE IF NOT EXISTS finance_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('goal', 'wishlist')),
  title TEXT NOT NULL,
  target_cents BIGINT NOT NULL CHECK (target_cents > 0),
  saved_cents BIGINT NOT NULL DEFAULT 0 CHECK (saved_cents >= 0),
  target_date DATE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_goals_user_kind_created
  ON finance_goals (user_id, kind, created_at DESC);
