import type {
  CreateWorkspaceRequest,
  PlanCatalogItem,
  PlanOverviewResponse,
  PlanTier,
  ShareableModuleId,
  SharedMemberOverview,
  WorkspaceInviteInfo,
  WorkspaceMemberInfo,
  WorkspacePlanTier,
  WorkspaceRole,
  WorkspaceSharedOverview,
  WorkspaceSummary,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

export const ALLOWED_SHAREABLE_MODULES: readonly ShareableModuleId[] = [
  'shopping',
  'meals',
  'finances',
  'habits',
  'reading',
] as const;

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    id: 'free',
    name: 'Individual (Grátis)',
    max_members: 1,
    description: 'Uso pessoal completo com todos os módulos e isolamento individual.',
    highlights: [
      'Todos os módulos individuais liberados',
      'Cofre de Finanças por PIN e exportação JSON',
      '1 pessoa por conta',
    ],
  },
  {
    id: 'couple',
    name: 'Casal',
    max_members: 2,
    description:
      'Espaço compartilhado para 2 pessoas com controle de visibilidade por módulo.',
    highlights: [
      'Até 2 membros no espaço compartilhado',
      'Compartilhe Compras, Cardápio, Finanças, Hábitos ou Leitura',
      'Notas pessoais e Cofre de Finanças continuam privados',
    ],
  },
  {
    id: 'family',
    name: 'Família',
    max_members: 6,
    description:
      'Espaço colaborativo para até 6 membros com privacidade individual preservada.',
    highlights: [
      'Até 6 membros no espaço compartilhado',
      'Convites por e-mail e gestão de membros pelo administrador',
      'Separação estrita entre módulos compartilhados e privados',
    ],
  },
];

export class WorkspaceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'WorkspaceError';
  }
}

interface WorkspaceRow {
  id: string;
  owner_user_id: string;
  name: string;
  plan_tier: WorkspacePlanTier;
  max_members: number;
  shared_modules: ShareableModuleId[];
  my_role: WorkspaceRole;
  created_at: Date;
  updated_at: Date;
}

interface MemberRow {
  workspace_id: string;
  user_id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joined_at: Date;
  has_finance_vault: boolean;
}

interface InviteRow {
  id: string;
  workspace_id: string;
  workspace_name?: string;
  workspace_plan_tier?: WorkspacePlanTier;
  invited_email: string;
  status: 'pending' | 'accepted' | 'declined' | 'revoked';
  expires_at: Date;
  created_at: Date;
}

function sanitizeModules(input?: ShareableModuleId[]): ShareableModuleId[] {
  if (!input) return ['shopping', 'meals'];
  return Array.from(
    new Set(
      input.filter((m): m is ShareableModuleId => ALLOWED_SHAREABLE_MODULES.includes(m))
    )
  );
}

export async function updateUserPlanTier(
  userId: string,
  planTier: 'free' | 'couple' | 'family'
): Promise<PlanTier> {
  const res = await pool.query<{ plan_tier: PlanTier }>(
    `UPDATE users SET plan_tier = $1, updated_at = NOW() WHERE id = $2 RETURNING plan_tier`,
    [planTier, userId]
  );
  if (!res.rows[0]) {
    throw new WorkspaceError(404, 'Usuário não encontrado.');
  }
  return res.rows[0].plan_tier;
}

export async function getPlanOverviewForUser(
  userId: string
): Promise<PlanOverviewResponse> {
  const userRes = await pool.query<{ email: string; plan_tier: PlanTier }>(
    `SELECT email, plan_tier FROM users WHERE id = $1`,
    [userId]
  );
  const currentUser = userRes.rows[0];
  if (!currentUser) {
    throw new WorkspaceError(404, 'Usuário não encontrado.');
  }

  const wsRes = await pool.query<WorkspaceRow>(
    `SELECT w.id, w.owner_user_id, w.name, w.plan_tier, w.max_members,
            w.shared_modules, wm.role AS my_role, w.created_at, w.updated_at
     FROM workspaces w
     INNER JOIN workspace_members wm ON wm.workspace_id = w.id
     WHERE wm.user_id = $1
     ORDER BY w.created_at DESC`,
    [userId]
  );

  const workspaceIds = wsRes.rows.map((w) => w.id);
  const membersByWs = new Map<string, WorkspaceMemberInfo[]>();
  const invitesByWs = new Map<string, WorkspaceInviteInfo[]>();

  if (workspaceIds.length > 0) {
    const [membersRes, invitesRes] = await Promise.all([
      pool.query<MemberRow>(
        `SELECT wm.workspace_id, wm.user_id, u.name, u.email, wm.role, wm.joined_at,
                (u.finance_pin_hash IS NOT NULL) AS has_finance_vault
         FROM workspace_members wm
         INNER JOIN users u ON u.id = wm.user_id
         WHERE wm.workspace_id = ANY($1::uuid[])
         ORDER BY wm.role DESC, wm.joined_at ASC`,
        [workspaceIds]
      ),
      pool.query<InviteRow>(
        `SELECT id, workspace_id, invited_email, status, expires_at, created_at
         FROM workspace_invites
         WHERE workspace_id = ANY($1::uuid[])
           AND status = 'pending'
           AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [workspaceIds]
      ),
    ]);

    for (const m of membersRes.rows) {
      const list = membersByWs.get(m.workspace_id) ?? [];
      list.push({
        user_id: m.user_id,
        name: m.name,
        email: m.email,
        role: m.role,
        joined_at: m.joined_at.toISOString(),
      });
      membersByWs.set(m.workspace_id, list);
    }

    for (const inv of invitesRes.rows) {
      const list = invitesByWs.get(inv.workspace_id) ?? [];
      list.push({
        id: inv.id,
        workspace_id: inv.workspace_id,
        invited_email: inv.invited_email,
        status: inv.status,
        expires_at: inv.expires_at.toISOString(),
        created_at: inv.created_at.toISOString(),
      });
      invitesByWs.set(inv.workspace_id, list);
    }
  }

  const incomingRes = await pool.query<InviteRow>(
    `SELECT wi.id, wi.workspace_id, w.name AS workspace_name,
            w.plan_tier AS workspace_plan_tier,
            wi.invited_email, wi.status, wi.expires_at, wi.created_at
     FROM workspace_invites wi
     INNER JOIN workspaces w ON w.id = wi.workspace_id
     WHERE LOWER(wi.invited_email) = LOWER($1)
       AND wi.status = 'pending'
       AND wi.expires_at > NOW()
     ORDER BY wi.created_at DESC`,
    [currentUser.email]
  );

  const workspaces: WorkspaceSummary[] = wsRes.rows.map((w) => ({
    id: w.id,
    owner_user_id: w.owner_user_id,
    name: w.name,
    plan_tier: w.plan_tier,
    max_members: Number(w.max_members),
    shared_modules: sanitizeModules(w.shared_modules),
    my_role: w.my_role,
    members: membersByWs.get(w.id) ?? [],
    pending_invites: invitesByWs.get(w.id) ?? [],
    created_at: w.created_at.toISOString(),
    updated_at: w.updated_at.toISOString(),
  }));

  const incoming_invites: WorkspaceInviteInfo[] = incomingRes.rows.map((inv) => ({
    id: inv.id,
    workspace_id: inv.workspace_id,
    workspace_name: inv.workspace_name,
    workspace_plan_tier: inv.workspace_plan_tier,
    invited_email: inv.invited_email,
    status: inv.status,
    expires_at: inv.expires_at.toISOString(),
    created_at: inv.created_at.toISOString(),
  }));

  return {
    plan_tier: currentUser.plan_tier,
    catalog: PLAN_CATALOG,
    workspaces,
    incoming_invites,
  };
}

export async function createWorkspaceForUser(
  userId: string,
  input: CreateWorkspaceRequest
): Promise<WorkspaceSummary> {
  const maxMembers = input.plan_tier === 'couple' ? 2 : 6;
  const sharedModules = sanitizeModules(input.shared_modules);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const wsRes = await client.query<{
      id: string;
      owner_user_id: string;
      name: string;
      plan_tier: WorkspacePlanTier;
      max_members: number;
      shared_modules: ShareableModuleId[];
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO workspaces (owner_user_id, name, plan_tier, max_members, shared_modules)
       VALUES ($1, $2, $3, $4, $5::text[])
       RETURNING id, owner_user_id, name, plan_tier, max_members, shared_modules, created_at, updated_at`,
      [userId, input.name.trim(), input.plan_tier, maxMembers, sharedModules]
    );
    const ws = wsRes.rows[0];

    await client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [ws.id, userId]
    );

    await client.query(
      `UPDATE users SET plan_tier = $1, updated_at = NOW() WHERE id = $2`,
      [input.plan_tier, userId]
    );

    const ownerRes = await client.query<{
      id: string;
      name: string;
      email: string;
    }>(`SELECT id, name, email FROM users WHERE id = $1`, [userId]);

    await client.query('COMMIT');

    const owner = ownerRes.rows[0];
    return {
      id: ws.id,
      owner_user_id: ws.owner_user_id,
      name: ws.name,
      plan_tier: ws.plan_tier,
      max_members: Number(ws.max_members),
      shared_modules: sanitizeModules(ws.shared_modules),
      my_role: 'owner',
      members: owner
        ? [
            {
              user_id: owner.id,
              name: owner.name,
              email: owner.email,
              role: 'owner',
              joined_at: ws.created_at.toISOString(),
            },
          ]
        : [],
      pending_invites: [],
      created_at: ws.created_at.toISOString(),
      updated_at: ws.updated_at.toISOString(),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getMembershipRole(
  workspaceId: string,
  userId: string
): Promise<WorkspaceRole | null> {
  const res = await pool.query<{ role: WorkspaceRole }>(
    `SELECT role FROM workspace_members WHERE workspace_id = $1 AND user_id = $2`,
    [workspaceId, userId]
  );
  return res.rows[0]?.role ?? null;
}

export async function updateWorkspaceModulesForOwner(
  workspaceId: string,
  userId: string,
  modules: ShareableModuleId[]
): Promise<ShareableModuleId[]> {
  const role = await getMembershipRole(workspaceId, userId);
  if (!role) {
    throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
  }
  if (role !== 'owner') {
    throw new WorkspaceError(
      403,
      'Apenas o administrador do espaço pode alterar os módulos compartilhados.'
    );
  }

  const sanitized = sanitizeModules(modules);
  const res = await pool.query<{ shared_modules: ShareableModuleId[] }>(
    `UPDATE workspaces
     SET shared_modules = $1::text[], updated_at = NOW()
     WHERE id = $2
     RETURNING shared_modules`,
    [sanitized, workspaceId]
  );
  return sanitizeModules(res.rows[0].shared_modules);
}

export async function createWorkspaceInviteForOwner(
  workspaceId: string,
  userId: string,
  email: string
): Promise<WorkspaceInviteInfo> {
  const role = await getMembershipRole(workspaceId, userId);
  if (!role) {
    throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
  }
  if (role !== 'owner') {
    throw new WorkspaceError(
      403,
      'Apenas o administrador do espaço pode enviar convites.'
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const ownerRes = await pool.query<{ email: string }>(
    `SELECT email FROM users WHERE id = $1`,
    [userId]
  );
  if (ownerRes.rows[0]?.email.toLowerCase() === normalizedEmail) {
    throw new WorkspaceError(400, 'Você já faz parte deste espaço compartilhado.');
  }

  const wsRes = await pool.query<{ max_members: number }>(
    `SELECT max_members FROM workspaces WHERE id = $1`,
    [workspaceId]
  );
  const maxMembers = Number(wsRes.rows[0]?.max_members ?? 2);

  const [memberCountRes, alreadyMemberRes, pendingCountRes, dupInviteRes] =
    await Promise.all([
      pool.query<{ c: number }>(
        `SELECT COUNT(*)::int AS c FROM workspace_members WHERE workspace_id = $1`,
        [workspaceId]
      ),
      pool.query<{ id: string }>(
        `SELECT wm.id
         FROM workspace_members wm
         INNER JOIN users u ON u.id = wm.user_id
         WHERE wm.workspace_id = $1 AND LOWER(u.email) = $2`,
        [workspaceId, normalizedEmail]
      ),
      pool.query<{ c: number }>(
        `SELECT COUNT(*)::int AS c
         FROM workspace_invites
         WHERE workspace_id = $1 AND status = 'pending' AND expires_at > NOW()`,
        [workspaceId]
      ),
      pool.query<{ id: string }>(
        `SELECT id
         FROM workspace_invites
         WHERE workspace_id = $1
           AND LOWER(invited_email) = $2
           AND status = 'pending'
           AND expires_at > NOW()`,
        [workspaceId, normalizedEmail]
      ),
    ]);

  if (alreadyMemberRes.rows[0]) {
    throw new WorkspaceError(409, 'Este e-mail já é membro do espaço.');
  }
  if (dupInviteRes.rows[0]) {
    throw new WorkspaceError(409, 'Já existe um convite pendente para este e-mail.');
  }
  if (memberCountRes.rows[0].c + pendingCountRes.rows[0].c >= maxMembers) {
    throw new WorkspaceError(
      409,
      `Limite de ${maxMembers} membros atingido para este plano.`
    );
  }

  const invRes = await pool.query<InviteRow>(
    `INSERT INTO workspace_invites (workspace_id, invited_by_user_id, invited_email)
     VALUES ($1, $2, $3)
     RETURNING id, workspace_id, invited_email, status, expires_at, created_at`,
    [workspaceId, userId, normalizedEmail]
  );

  const inv = invRes.rows[0];
  return {
    id: inv.id,
    workspace_id: inv.workspace_id,
    invited_email: inv.invited_email,
    status: inv.status,
    expires_at: inv.expires_at.toISOString(),
    created_at: inv.created_at.toISOString(),
  };
}

export async function acceptWorkspaceInviteForUser(
  inviteId: string,
  userId: string
): Promise<{ workspace_id: string }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const userRes = await client.query<{ email: string }>(
      `SELECT email FROM users WHERE id = $1`,
      [userId]
    );
    const userEmail = userRes.rows[0]?.email;
    if (!userEmail) {
      throw new WorkspaceError(404, 'Usuário não encontrado.');
    }

    const invRes = await client.query<{
      id: string;
      workspace_id: string;
      invited_email: string;
      status: string;
      expires_at: Date;
    }>(
      `SELECT id, workspace_id, invited_email, status, expires_at
       FROM workspace_invites
       WHERE id = $1
       FOR UPDATE`,
      [inviteId]
    );
    const invite = invRes.rows[0];
    if (
      !invite ||
      invite.invited_email.toLowerCase() !== userEmail.toLowerCase() ||
      invite.status !== 'pending'
    ) {
      throw new WorkspaceError(404, 'Convite não encontrado ou já utilizado.');
    }
    if (invite.expires_at.getTime() <= Date.now()) {
      throw new WorkspaceError(400, 'Este convite expirou.');
    }

    const wsRes = await client.query<{
      id: string;
      plan_tier: WorkspacePlanTier;
      max_members: number;
    }>(`SELECT id, plan_tier, max_members FROM workspaces WHERE id = $1 FOR UPDATE`, [
      invite.workspace_id,
    ]);
    const ws = wsRes.rows[0];
    if (!ws) {
      throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
    }

    const countRes = await client.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c FROM workspace_members WHERE workspace_id = $1`,
      [ws.id]
    );
    if (countRes.rows[0].c >= Number(ws.max_members)) {
      throw new WorkspaceError(409, 'Este espaço já atingiu o limite de membros.');
    }

    await client.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role)
       VALUES ($1, $2, 'member')
       ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [ws.id, userId]
    );

    await client.query(`UPDATE workspace_invites SET status = 'accepted' WHERE id = $1`, [
      invite.id,
    ]);

    await client.query(
      `UPDATE users SET plan_tier = $1, updated_at = NOW() WHERE id = $2 AND plan_tier = 'free'`,
      [ws.plan_tier, userId]
    );

    await client.query('COMMIT');
    return { workspace_id: ws.id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function removeWorkspaceMemberForUser(
  workspaceId: string,
  actorUserId: string,
  targetUserId: string
): Promise<void> {
  const actorRole = await getMembershipRole(workspaceId, actorUserId);
  if (!actorRole) {
    throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
  }

  const isSelf = actorUserId === targetUserId;
  if (!isSelf && actorRole !== 'owner') {
    throw new WorkspaceError(
      403,
      'Apenas o administrador pode remover outros membros do espaço.'
    );
  }
  if (isSelf && actorRole === 'owner') {
    throw new WorkspaceError(
      400,
      'O administrador não pode sair do próprio espaço. Exclua o espaço se desejar encerrá-lo.'
    );
  }

  const res = await pool.query<{ id: string }>(
    `DELETE FROM workspace_members
     WHERE workspace_id = $1 AND user_id = $2
     RETURNING id`,
    [workspaceId, targetUserId]
  );
  if (res.rowCount !== 1) {
    throw new WorkspaceError(404, 'Membro não encontrado neste espaço.');
  }
}

export async function deleteWorkspaceForOwner(
  workspaceId: string,
  userId: string
): Promise<void> {
  const role = await getMembershipRole(workspaceId, userId);
  if (!role) {
    throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
  }
  if (role !== 'owner') {
    throw new WorkspaceError(
      403,
      'Apenas o administrador pode excluir este espaço compartilhado.'
    );
  }

  await pool.query(`DELETE FROM workspaces WHERE id = $1`, [workspaceId]);
}

/**
 * Returns non-sensitive shared module highlights ONLY for modules enabled in `shared_modules`.
 * Private data (personal_notes, spirituality, etc.) is NEVER included.
 * Any member with Finance Vault (finance_pin_hash IS NOT NULL) has their financial stats
 * strictly hidden (`finance_vault_protected: true`).
 */
export async function getWorkspaceSharedOverview(
  workspaceId: string,
  userId: string
): Promise<WorkspaceSharedOverview> {
  const role = await getMembershipRole(workspaceId, userId);
  if (!role) {
    throw new WorkspaceError(404, 'Espaço compartilhado não encontrado.');
  }

  const wsRes = await pool.query<{ shared_modules: ShareableModuleId[] }>(
    `SELECT shared_modules FROM workspaces WHERE id = $1`,
    [workspaceId]
  );
  const sharedModules = sanitizeModules(wsRes.rows[0]?.shared_modules);

  const membersRes = await pool.query<MemberRow>(
    `SELECT wm.workspace_id, wm.user_id, u.name, u.email, wm.role, wm.joined_at,
            (u.finance_pin_hash IS NOT NULL) AS has_finance_vault
     FROM workspace_members wm
     INNER JOIN users u ON u.id = wm.user_id
     WHERE wm.workspace_id = $1
     ORDER BY wm.role DESC, wm.joined_at ASC`,
    [workspaceId]
  );

  const memberIds = membersRes.rows.map((m) => m.user_id);

  const shoppingCounts = new Map<string, number>();
  const mealCounts = new Map<string, number>();
  const habitCounts = new Map<string, number>();
  const bookCounts = new Map<string, number>();
  const financeCounts = new Map<string, number>();

  if (memberIds.length > 0) {
    const queries: Array<Promise<void>> = [];

    if (sharedModules.includes('shopping')) {
      queries.push(
        pool
          .query<{ user_id: string; c: number }>(
            `SELECT user_id, COUNT(*)::int AS c FROM shopping_items WHERE user_id = ANY($1::uuid[]) GROUP BY user_id`,
            [memberIds]
          )
          .then((r) => {
            for (const row of r.rows) shoppingCounts.set(row.user_id, row.c);
          })
      );
    }
    if (sharedModules.includes('meals')) {
      queries.push(
        pool
          .query<{ user_id: string; c: number }>(
            `SELECT user_id, COUNT(*)::int AS c FROM meal_entries WHERE user_id = ANY($1::uuid[]) GROUP BY user_id`,
            [memberIds]
          )
          .then((r) => {
            for (const row of r.rows) mealCounts.set(row.user_id, row.c);
          })
      );
    }
    if (sharedModules.includes('habits')) {
      queries.push(
        pool
          .query<{ user_id: string; c: number }>(
            `SELECT user_id, COUNT(*)::int AS c FROM habits WHERE user_id = ANY($1::uuid[]) GROUP BY user_id`,
            [memberIds]
          )
          .then((r) => {
            for (const row of r.rows) habitCounts.set(row.user_id, row.c);
          })
      );
    }
    if (sharedModules.includes('reading')) {
      queries.push(
        pool
          .query<{ user_id: string; c: number }>(
            `SELECT user_id, COUNT(*)::int AS c FROM books WHERE user_id = ANY($1::uuid[]) GROUP BY user_id`,
            [memberIds]
          )
          .then((r) => {
            for (const row of r.rows) bookCounts.set(row.user_id, row.c);
          })
      );
    }
    if (sharedModules.includes('finances')) {
      // Strictly exclude members whose Finance Vault (PIN) is enabled!
      const nonVaultMemberIds = membersRes.rows
        .filter((m) => !m.has_finance_vault)
        .map((m) => m.user_id);

      if (nonVaultMemberIds.length > 0) {
        queries.push(
          pool
            .query<{ user_id: string; c: number }>(
              `SELECT user_id, COUNT(*)::int AS c FROM transactions WHERE user_id = ANY($1::uuid[]) GROUP BY user_id`,
              [nonVaultMemberIds]
            )
            .then((r) => {
              for (const row of r.rows) financeCounts.set(row.user_id, row.c);
            })
        );
      }
    }

    await Promise.all(queries);
  }

  const members: SharedMemberOverview[] = membersRes.rows.map((m) => {
    const entry: SharedMemberOverview = {
      user_id: m.user_id,
      name: m.name,
      role: m.role,
    };
    if (sharedModules.includes('shopping')) {
      entry.shopping_items_count = shoppingCounts.get(m.user_id) ?? 0;
    }
    if (sharedModules.includes('meals')) {
      entry.meals_count = mealCounts.get(m.user_id) ?? 0;
    }
    if (sharedModules.includes('habits')) {
      entry.habits_count = habitCounts.get(m.user_id) ?? 0;
    }
    if (sharedModules.includes('reading')) {
      entry.books_count = bookCounts.get(m.user_id) ?? 0;
    }
    if (sharedModules.includes('finances')) {
      if (m.has_finance_vault) {
        entry.finance_vault_protected = true;
      } else {
        entry.finance_vault_protected = false;
        entry.finance_transactions_count = financeCounts.get(m.user_id) ?? 0;
      }
    }
    return entry;
  });

  return {
    workspace_id: workspaceId,
    shared_modules: sharedModules,
    members,
  };
}
