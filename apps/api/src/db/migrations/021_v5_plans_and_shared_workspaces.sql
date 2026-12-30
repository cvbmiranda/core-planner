-- V5: Plans (free, couple, family) and Shared Workspaces with module visibility controls.

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_plan_tier_check;

ALTER TABLE users
  ADD CONSTRAINT users_plan_tier_check
    CHECK (plan_tier IN ('free', 'pro', 'couple', 'family'));

CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  plan_tier TEXT NOT NULL CHECK (plan_tier IN ('couple', 'family')),
  max_members INTEGER NOT NULL CHECK (max_members >= 2 AND max_members <= 10),
  shared_modules TEXT[] NOT NULL DEFAULT ARRAY['shopping', 'meals']::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_owner
  ON workspaces (owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_members_user
  ON workspace_members (user_id, workspace_id);

CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace
  ON workspace_members (workspace_id, role);

CREATE TABLE IF NOT EXISTS workspace_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  invited_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspace_invites_email_status
  ON workspace_invites (LOWER(invited_email), status);

CREATE INDEX IF NOT EXISTS idx_workspace_invites_workspace_status
  ON workspace_invites (workspace_id, status);
