import type { PlanTier } from './user.js';

export type WorkspacePlanTier = 'couple' | 'family';
export type WorkspaceRole = 'owner' | 'member';
export type WorkspaceInviteStatus = 'pending' | 'accepted' | 'declined' | 'revoked';

/** Modules that can be opted into workspace sharing. Private modules (personal, vault, etc.) are never shareable. */
export type ShareableModuleId = 'shopping' | 'meals' | 'finances' | 'habits' | 'reading';

export type DataVisibility = 'private' | 'shared';

export interface WorkspaceMemberInfo {
  user_id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joined_at: string;
}

export interface WorkspaceInviteInfo {
  id: string;
  workspace_id: string;
  workspace_name?: string;
  workspace_plan_tier?: WorkspacePlanTier;
  invited_email: string;
  status: WorkspaceInviteStatus;
  expires_at: string;
  created_at: string;
}

export interface WorkspaceSummary {
  id: string;
  owner_user_id: string;
  name: string;
  plan_tier: WorkspacePlanTier;
  max_members: number;
  shared_modules: ShareableModuleId[];
  my_role: WorkspaceRole;
  members: WorkspaceMemberInfo[];
  pending_invites: WorkspaceInviteInfo[];
  created_at: string;
  updated_at: string;
}

export interface PlanCatalogItem {
  id: 'free' | 'couple' | 'family';
  name: string;
  max_members: number;
  description: string;
  highlights: string[];
}

export interface PlanOverviewResponse {
  plan_tier: PlanTier;
  catalog: PlanCatalogItem[];
  workspaces: WorkspaceSummary[];
  incoming_invites: WorkspaceInviteInfo[];
}

export interface CreateWorkspaceRequest {
  name: string;
  plan_tier: WorkspacePlanTier;
  shared_modules?: ShareableModuleId[];
}

export interface UpdateWorkspaceModulesRequest {
  shared_modules: ShareableModuleId[];
}

export interface CreateWorkspaceInviteRequest {
  email: string;
}

export interface SharedMemberOverview {
  user_id: string;
  name: string;
  role: WorkspaceRole;
  shopping_items_count?: number;
  meals_count?: number;
  habits_count?: number;
  books_count?: number;
  finance_vault_protected?: boolean;
  finance_transactions_count?: number;
}

export interface WorkspaceSharedOverview {
  workspace_id: string;
  shared_modules: ShareableModuleId[];
  members: SharedMemberOverview[];
}
