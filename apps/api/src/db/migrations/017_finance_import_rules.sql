CREATE TABLE IF NOT EXISTS finance_categorization_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'any' CHECK (direction IN ('any', 'income', 'expense')),
  category TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 100 CHECK (priority >= 0 AND priority <= 10000),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_finance_cat_rules_user_active_priority
  ON finance_categorization_rules (user_id, active, priority ASC, created_at ASC);

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS import_batch_id UUID,
  ADD COLUMN IF NOT EXISTS import_dedup_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_transactions_user_import_dedup
  ON transactions (user_id, import_dedup_hash)
  WHERE import_dedup_hash IS NOT NULL;
