ALTER TABLE users
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS onboarding_focus TEXT
    CHECK (
      onboarding_focus IS NULL
      OR onboarding_focus IN ('habits', 'finances', 'shopping', 'reading', 'meals', 'personal')
    ),
  ADD COLUMN IF NOT EXISTS onboarding_goal TEXT
    CHECK (onboarding_goal IS NULL OR char_length(onboarding_goal) <= 160);
