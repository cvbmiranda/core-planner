ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS visible_modules TEXT[] NOT NULL DEFAULT ARRAY[
    'habits',
    'finances',
    'shopping',
    'reading',
    'meals',
    'personal'
  ]::TEXT[],
  ADD COLUMN IF NOT EXISTS onboarding_focuses TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS finance_pin_hash TEXT;
