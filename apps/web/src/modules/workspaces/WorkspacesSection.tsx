import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Lock,
  MailPlus,
  Plus,
  ShieldCheck,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  PlanOverviewResponse,
  ShareableModuleId,
  WorkspacePlanTier,
  WorkspaceSharedOverview,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { ApiError } from '../habits/habits.api';
import {
  acceptWorkspaceInviteApi,
  createWorkspaceApi,
  deleteWorkspaceApi,
  fetchPlanOverview,
  fetchWorkspaceSharedOverview,
  inviteWorkspaceMemberApi,
  removeWorkspaceMemberApi,
  updateMyPlanApi,
  updateWorkspaceModulesApi,
} from './workspaces.api';
import { AppSelect } from '../../shared/components/AppSelect';

const SHAREABLE_MODULE_LABELS: Array<{ id: ShareableModuleId; label: string }> = [
  { id: 'shopping', label: 'Compras' },
  { id: 'meals', label: 'Saúde' },
  { id: 'finances', label: 'Finanças' },
  { id: 'habits', label: 'Hábitos' },
  { id: 'reading', label: 'Mídia & Lazer' },
];

interface WorkspacesSectionProps {
  token: string;
  currentUserId?: string;
  onPlanChanged?: (overview: PlanOverviewResponse) => void;
  onUnauthorized: () => void;
}

export function WorkspacesSection({
  token,
  currentUserId,
  onPlanChanged,
  onUnauthorized,
}: WorkspacesSectionProps) {
  const [overview, setOverview] = useState<PlanOverviewResponse | null>(null);
  const [sharedByWs, setSharedByWs] = useState<Record<string, WorkspaceSharedOverview>>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create workspace form
  const [wsName, setWsName] = useState('');
  const [wsTier, setWsTier] = useState<WorkspacePlanTier>('couple');

  // Invite form per workspace
  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});
  const onPlanChangedRef = useRef(onPlanChanged);
  useEffect(() => {
    onPlanChangedRef.current = onPlanChanged;
  }, [onPlanChanged]);

  const refreshAll = useCallback(async () => {
    try {
      const data = await fetchPlanOverview(token);
      setOverview(data);
      onPlanChangedRef.current?.(data);

      const overviews = await Promise.all(
        data.workspaces.map(async (ws) => {
          try {
            const ov = await fetchWorkspaceSharedOverview(token, ws.id);
            return [ws.id, ov] as const;
          } catch {
            return null;
          }
        })
      );
      const nextMap: Record<string, WorkspaceSharedOverview> = {};
      for (const pair of overviews) {
        if (pair) nextMap[pair[0]] = pair[1];
      }
      setSharedByWs(nextMap);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao carregar planos.');
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    fetchPlanOverview(token)
      .then((data) => {
        if (cancelled) return;
        setOverview(data);
        onPlanChangedRef.current?.(data);
        return Promise.all(
          data.workspaces.map(async (ws) => {
            try {
              const ov = await fetchWorkspaceSharedOverview(token, ws.id);
              return [ws.id, ov] as const;
            } catch {
              return null;
            }
          })
        );
      })
      .then((pairs) => {
        if (cancelled || !pairs) return;
        const map: Record<string, WorkspaceSharedOverview> = {};
        for (const p of pairs) {
          if (p) map[p[0]] = p[1];
        }
        setSharedByWs(map);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar planos.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const handleSelectPlan = async (tier: 'free' | 'couple' | 'family') => {
    if (busy || overview?.plan_tier === tier) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateMyPlanApi(token, tier);
      await refreshAll();
      setNotice('Plano atualizado com sucesso.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar plano.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateWorkspace = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !wsName.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createWorkspaceApi(token, {
        name: wsName.trim(),
        plan_tier: wsTier,
        shared_modules: ['shopping', 'meals'],
      });
      setWsName('');
      await refreshAll();
      setNotice('Espaço compartilhado criado.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar espaço.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleModule = async (
    workspaceId: string,
    current: ShareableModuleId[],
    mod: ShareableModuleId
  ) => {
    if (busy) return;
    const next = current.includes(mod)
      ? current.filter((m) => m !== mod)
      : [...current, mod];
    setBusy(true);
    setError(null);
    try {
      await updateWorkspaceModulesApi(token, workspaceId, next);
      await refreshAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar módulos.');
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async (event: FormEvent, workspaceId: string) => {
    event.preventDefault();
    const email = (inviteEmails[workspaceId] ?? '').trim();
    if (busy || !email) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await inviteWorkspaceMemberApi(token, workspaceId, email);
      setInviteEmails((prev) => ({ ...prev, [workspaceId]: '' }));
      await refreshAll();
      setNotice(`Convite registrado para ${email}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar convite.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (inviteId: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await acceptWorkspaceInviteApi(token, inviteId);
      await refreshAll();
      setNotice('Convite aceito. Você agora faz parte do espaço compartilhado.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aceitar convite.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-500 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        Carregando planos e espaços compartilhados...
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.account.iconPill}`}
          >
            <Users className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">
              Planos e Espaço Compartilhado (Casal / Família)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compartilhe apenas os módulos escolhidos. Dados pessoais e o Cofre de
              Finanças permanecem sempre privados.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}

      {/* Plan comparison */}
      {overview && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {overview.catalog.map((plan) => {
            const active = overview.plan_tier === plan.id;
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-400 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{plan.name}</h3>
                    {active && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {plan.description}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-1.5">
                        <ShieldCheck
                          className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400"
                          strokeWidth={1.75}
                        />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busy || active}
                  onClick={() => void handleSelectPlan(plan.id)}
                  className={`mt-3 min-h-9 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      : 'bg-slate-800 text-white hover:bg-slate-900 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white'
                  }`}
                >
                  {active ? 'Plano atual' : `Usar ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Incoming invites */}
      {overview && overview.incoming_invites.length > 0 && (
        <div className="mt-4 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
          <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
            Convites recebidos ({overview.incoming_invites.length})
          </p>
          {overview.incoming_invites.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900"
            >
              <span>
                Espaço <strong>{inv.workspace_name ?? 'Compartilhado'}</strong> (
                {inv.workspace_plan_tier === 'family' ? 'Família' : 'Casal'})
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAcceptInvite(inv.id)}
                className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Aceitar convite
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Create workspace */}
      <form
        onSubmit={handleCreateWorkspace}
        className="mt-5 grid grid-cols-1 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-12 dark:border-slate-800"
      >
        <input
          type="text"
          required
          minLength={2}
          maxLength={80}
          value={wsName}
          onChange={(e) => setWsName(e.target.value)}
          placeholder="Nome do espaço (ex.: Casa, Família Silva)"
          aria-label="Nome do espaço compartilhado"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm sm:col-span-6 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={wsTier}
          onChange={(e) => setWsTier(e.target.value as WorkspacePlanTier)}
          aria-label="Tipo de espaço"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="couple">Casal (até 2)</option>
          <option value="family">Família (até 6)</option>
        </AppSelect>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50 sm:col-span-3 dark:bg-slate-200 dark:text-slate-900"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          Criar espaço
        </button>
      </form>

      {/* Active workspaces */}
      {overview && overview.workspaces.length > 0 && (
        <div className="mt-4 space-y-4">
          {overview.workspaces.map((ws) => {
            const isOwner = ws.my_role === 'owner';
            const sharedOv = sharedByWs[ws.id];
            return (
              <div
                key={ws.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold">{ws.name}</h3>
                      <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {ws.plan_tier === 'family' ? 'Família' : 'Casal'} •{' '}
                        {ws.members.length}/{ws.max_members}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Seu papel: {isOwner ? 'Administrador' : 'Membro'}
                    </p>
                  </div>

                  {isOwner && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void deleteWorkspaceApi(token, ws.id).then(refreshAll);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Excluir espaço
                    </button>
                  )}
                </div>

                {/* Module visibility toggles */}
                <div className="mt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Módulos compartilhados
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {SHAREABLE_MODULE_LABELS.map((mod) => {
                      const active = ws.shared_modules.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          disabled={busy || !isOwner}
                          aria-pressed={active}
                          onClick={() =>
                            void handleToggleModule(ws.id, ws.shared_modules, mod.id)
                          }
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-70 ${
                            active
                              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                              : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Members */}
                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Membros
                  </p>
                  {ws.members.map((member) => {
                    const stats = sharedOv?.members.find(
                      (m) => m.user_id === member.user_id
                    );
                    const canRemove =
                      (isOwner && member.role !== 'owner') ||
                      (!isOwner && member.user_id === currentUserId);

                    return (
                      <div
                        key={member.user_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 dark:text-slate-100">
                            {member.name}{' '}
                            <span className="font-normal text-slate-500">
                              ({member.email})
                            </span>
                          </p>
                          {stats && (
                            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              {stats.shopping_items_count !== undefined && (
                                <span>Compras: {stats.shopping_items_count}</span>
                              )}
                              {stats.meals_count !== undefined && (
                                <span>Refeições: {stats.meals_count}</span>
                              )}
                              {stats.habits_count !== undefined && (
                                <span>Hábitos: {stats.habits_count}</span>
                              )}
                              {stats.books_count !== undefined && (
                                <span>Livros: {stats.books_count}</span>
                              )}
                              {stats.finance_vault_protected ? (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                  <Lock className="h-3 w-3" strokeWidth={1.75} />
                                  Finanças protegidas pelo Cofre
                                </span>
                              ) : stats.finance_transactions_count !== undefined ? (
                                <span>
                                  Transações: {stats.finance_transactions_count}
                                </span>
                              ) : null}
                            </p>
                          )}
                        </div>
                        {canRemove && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              void removeWorkspaceMemberApi(
                                token,
                                ws.id,
                                member.user_id
                              ).then(refreshAll);
                            }}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <UserMinus className="h-3.5 w-3.5" strokeWidth={1.75} />
                            {member.user_id === currentUserId ? 'Sair' : 'Remover'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Invite form (owner only) */}
                {isOwner && ws.members.length < ws.max_members && (
                  <form
                    onSubmit={(e) => void handleInvite(e, ws.id)}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={inviteEmails[ws.id] ?? ''}
                      onChange={(e) =>
                        setInviteEmails((prev) => ({
                          ...prev,
                          [ws.id]: e.target.value,
                        }))
                      }
                      placeholder="E-mail da pessoa para convidar"
                      aria-label="E-mail para convite"
                      className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <MailPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Convidar
                    </button>
                  </form>
                )}

                {ws.pending_invites.length > 0 && (
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Convites pendentes:{' '}
                    {ws.pending_invites.map((i) => i.invited_email).join(', ')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
