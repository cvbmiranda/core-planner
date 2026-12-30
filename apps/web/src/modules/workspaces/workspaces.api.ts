import type {
  CreateWorkspaceRequest,
  PlanOverviewResponse,
  PlanTier,
  ShareableModuleId,
  WorkspaceInviteInfo,
  WorkspaceSharedOverview,
  WorkspaceSummary,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export function fetchPlanOverview(token: string): Promise<PlanOverviewResponse> {
  return apiRequest<PlanOverviewResponse>('/me/plan', { token });
}

export async function updateMyPlanApi(
  token: string,
  planTier: 'free' | 'couple' | 'family'
): Promise<PlanTier> {
  const data = await apiRequest<{ plan_tier: PlanTier }>('/me/plan', {
    method: 'PUT',
    token,
    body: JSON.stringify({ plan_tier: planTier }),
  });
  return data.plan_tier;
}

export async function createWorkspaceApi(
  token: string,
  input: CreateWorkspaceRequest
): Promise<WorkspaceSummary> {
  const data = await apiRequest<{ workspace: WorkspaceSummary }>('/workspaces', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.workspace;
}

export async function updateWorkspaceModulesApi(
  token: string,
  workspaceId: string,
  sharedModules: ShareableModuleId[]
): Promise<ShareableModuleId[]> {
  const data = await apiRequest<{ shared_modules: ShareableModuleId[] }>(
    `/workspaces/${workspaceId}/modules`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify({ shared_modules: sharedModules }),
    }
  );
  return data.shared_modules;
}

export async function inviteWorkspaceMemberApi(
  token: string,
  workspaceId: string,
  email: string
): Promise<WorkspaceInviteInfo> {
  const data = await apiRequest<{ invite: WorkspaceInviteInfo }>(
    `/workspaces/${workspaceId}/invites`,
    {
      method: 'POST',
      token,
      body: JSON.stringify({ email }),
    }
  );
  return data.invite;
}

export async function acceptWorkspaceInviteApi(
  token: string,
  inviteId: string
): Promise<void> {
  await apiRequest<{ workspace_id: string }>(`/workspaces/invites/${inviteId}/accept`, {
    method: 'POST',
    token,
  });
}

export async function removeWorkspaceMemberApi(
  token: string,
  workspaceId: string,
  memberUserId: string
): Promise<void> {
  await apiRequest<void>(`/workspaces/${workspaceId}/members/${memberUserId}`, {
    method: 'DELETE',
    token,
  });
}

export async function deleteWorkspaceApi(
  token: string,
  workspaceId: string
): Promise<void> {
  await apiRequest<void>(`/workspaces/${workspaceId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchWorkspaceSharedOverview(
  token: string,
  workspaceId: string
): Promise<WorkspaceSharedOverview> {
  const data = await apiRequest<{ overview: WorkspaceSharedOverview }>(
    `/workspaces/${workspaceId}/shared-overview`,
    { token }
  );
  return data.overview;
}
