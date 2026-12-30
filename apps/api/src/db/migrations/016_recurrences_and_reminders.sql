CREATE TABLE IF NOT EXISTS recurrence_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('finance_income', 'finance_expense', 'shopping_item')),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_cents BIGINT CHECK (amount_cents IS NULL OR amount_cents > 0),
  quantity TEXT,
  shopping_list_id UUID REFERENCES shopping_lists(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  day_of_week SMALLINT CHECK (day_of_week IS NULL OR (day_of_week >= 0 AND day_of_week <= 6)),
  day_of_month SMALLINT CHECK (day_of_month IS NULL OR (day_of_month >= 1 AND day_of_month <= 31)),
  start_date DATE NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_recurrence_amount_by_kind CHECK (
    (kind IN ('finance_income', 'finance_expense') AND amount_cents IS NOT NULL AND amount_cents > 0)
    OR (kind = 'shopping_item' AND amount_cents IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_recurrence_rules_user_active
  ON recurrence_rules (user_id, active, kind);

CREATE TABLE IF NOT EXISTS recurrence_occurrences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL REFERENCES recurrence_rules(id) ON DELETE CASCADE,
  occurrence_date DATE NOT NULL,
  generated_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  generated_shopping_item_id UUID REFERENCES shopping_items(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (rule_id, occurrence_date)
);

CREATE INDEX IF NOT EXISTS idx_recurrence_occurrences_user_date
  ON recurrence_occurrences (user_id, occurrence_date DESC);

CREATE TABLE IF NOT EXISTS reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module TEXT NOT NULL CHECK (module IN ('habits', 'finances', 'shopping', 'meals', 'reading', 'personal', 'general')),
  title TEXT NOT NULL,
  notes TEXT,
  remind_date DATE NOT NULL,
  remind_time TEXT NOT NULL DEFAULT '09:00',
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'dismissed')),
  email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_status_date
  ON reminders (user_id, status, remind_date ASC, remind_time ASC);
