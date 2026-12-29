ALTER TABLE users
  ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT 'indigo';

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_accent_color_check;

ALTER TABLE users
  ADD CONSTRAINT users_accent_color_check
  CHECK (accent_color IN ('indigo', 'emerald', 'sky', 'amber', 'violet', 'rose', 'slate'));

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS installment_group_id UUID,
  ADD COLUMN IF NOT EXISTS installment_number INTEGER,
  ADD COLUMN IF NOT EXISTS installment_total INTEGER;

ALTER TABLE transactions
  DROP CONSTRAINT IF EXISTS transactions_installments_check;

ALTER TABLE transactions
  ADD CONSTRAINT transactions_installments_check
  CHECK (
    (installment_group_id IS NULL AND installment_number IS NULL AND installment_total IS NULL)
    OR (
      installment_group_id IS NOT NULL
      AND installment_total >= 2
      AND installment_total <= 36
      AND installment_number >= 1
      AND installment_number <= installment_total
    )
  );

CREATE INDEX IF NOT EXISTS idx_transactions_installment_group
  ON transactions (user_id, installment_group_id)
  WHERE installment_group_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS finance_goal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES finance_goals(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('deposit', 'withdraw')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_goal_entries_goal_created
  ON finance_goal_entries (user_id, goal_id, created_at DESC);

CREATE TABLE IF NOT EXISTS finance_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  due_date DATE NOT NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_bills_user_due
  ON finance_bills (user_id, due_date ASC, created_at DESC);

CREATE TABLE IF NOT EXISTS finance_investments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  invested_cents BIGINT NOT NULL DEFAULT 0 CHECK (invested_cents >= 0),
  current_cents BIGINT NOT NULL DEFAULT 0 CHECK (current_cents >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_investments_user_created
  ON finance_investments (user_id, created_at DESC);
