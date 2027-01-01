import { useState, type FormEvent } from 'react';
import { CheckCircle2, Gift, History, Minus, Plus, Target, Trash2 } from 'lucide-react';
import type {
  CreateFinanceGoalRequest,
  FinanceGoal,
  FinanceGoalEntry,
  FinanceGoalKind,
  UpdateFinanceGoalRequest,
} from '@core-planner/shared-types';
import { getCached, setCached } from '../../shared/cache/memoryCache';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  getLocalTodayKey,
  parseLocalDateKey,
} from '../../shared/utils/date';
import { fetchGoalEntries, formatCentsBRL, parseCurrencyToCents } from './finance.api';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface FinanceGoalsSectionProps {
  token: string;
  goals: FinanceGoal[];
  onCreateGoal: (payload: CreateFinanceGoalRequest) => Promise<void>;
  onUpdateGoal: (goalId: string, payload: UpdateFinanceGoalRequest) => Promise<void>;
  onDeleteGoal: (goalId: string) => Promise<void>;
}

function computeGoalPace(
  remainingCents: number,
  targetDate: string | null
): { dailyCents: number; weeklyCents: number; monthlyCents: number } | null {
  if (remainingCents <= 0 || !targetDate) return null;
  const today = parseLocalDateKey(getLocalTodayKey());
  const target = parseLocalDateKey(targetDate);
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diffDays <= 0) return null;
  const dailyCents = Math.ceil(remainingCents / diffDays);
  const weeklyCents = Math.ceil(remainingCents / Math.max(1, diffDays / 7));
  const monthlyCents = Math.ceil(remainingCents / Math.max(1, diffDays / 30));
  return { dailyCents, weeklyCents, monthlyCents };
}

export function FinanceGoalsSection({
  token,
  goals,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}: FinanceGoalsSectionProps) {
  const [activeKind, setActiveKind] = useState<FinanceGoalKind>('goal');
  const [title, setTitle] = useState('');
  const [targetInput, setTargetInput] = useState('');
  const [savedInput, setSavedInput] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [creating, setCreating] = useState(false);

  const [actionGoalId, setActionGoalId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [actionAmountInput, setActionAmountInput] = useState('');
  const [actionNoteInput, setActionNoteInput] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [entriesByGoal, setEntriesByGoal] = useState<Record<string, FinanceGoalEntry[]>>(
    {}
  );
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);

  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const filtered = goals.filter((g) => g.kind === activeKind);
  const goalCount = goals.filter((g) => g.kind === 'goal').length;
  const wishlistCount = goals.filter((g) => g.kind === 'wishlist').length;

  const loadGoalHistory = async (goalId: string, force = false) => {
    const cacheKey = `finance:goal-entries:${goalId}`;
    if (!force) {
      const cached = getCached<FinanceGoalEntry[]>(cacheKey);
      if (cached) {
        setEntriesByGoal((prev) => ({ ...prev, [goalId]: cached }));
        return;
      }
    }
    setLoadingHistoryId(goalId);
    try {
      const entries = await fetchGoalEntries(token, goalId);
      setCached(cacheKey, entries);
      setEntriesByGoal((prev) => ({ ...prev, [goalId]: entries }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar histórico.');
    } finally {
      setLoadingHistoryId((prev) => (prev === goalId ? null : prev));
    }
  };

  const handleToggleHistory = (goalId: string) => {
    if (expandedHistoryId === goalId) {
      setExpandedHistoryId(null);
      return;
    }
    setExpandedHistoryId(goalId);
    void loadGoalHistory(goalId);
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;

    const trimmedTitle = title.trim();
    const targetCents = parseCurrencyToCents(targetInput);
    if (!trimmedTitle) {
      setError('Informe um título.');
      return;
    }
    if (targetCents === null) {
      setError('Informe um valor alvo válido maior que zero (ex.: 2.500,00).');
      return;
    }

    let savedCents = 0;
    if (savedInput.trim()) {
      const parsedSaved = parseCurrencyToCents(savedInput);
      if (parsedSaved === null) {
        setError('Valor já guardado inválido. Deixe vazio para começar em R$ 0,00.');
        return;
      }
      savedCents = parsedSaved;
    }

    setCreating(true);
    setError(null);
    try {
      await onCreateGoal({
        kind: activeKind,
        title: trimmedTitle,
        target_cents: targetCents,
        saved_cents: savedCents,
        target_date: targetDate || null,
      });
      setTitle('');
      setTargetInput('');
      setSavedInput('');
      setTargetDate('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar meta.');
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitAction = async (event: FormEvent, goalId: string) => {
    event.preventDefault();
    if (submittingAction) return;

    const cents = parseCurrencyToCents(actionAmountInput);
    if (cents === null) {
      setError(
        actionMode === 'deposit'
          ? 'Informe um valor de aporte válido maior que zero (ex.: 150,00).'
          : 'Informe um valor de retirada válido maior que zero (ex.: 100,00).'
      );
      return;
    }

    setSubmittingAction(true);
    setError(null);
    try {
      const note = actionNoteInput.trim() || null;
      await onUpdateGoal(
        goalId,
        actionMode === 'deposit'
          ? { add_cents: cents, entry_note: note }
          : { withdraw_cents: cents, entry_note: note }
      );
      setActionGoalId(null);
      setActionAmountInput('');
      setActionNoteInput('');
      if (expandedHistoryId === goalId) {
        await loadGoalHistory(goalId, true);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : actionMode === 'deposit'
            ? 'Erro ao registrar aporte.'
            : 'Erro ao registrar retirada.'
      );
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDelete = async (goalId: string) => {
    setDeletingIds((prev) => new Set(prev).add(goalId));
    setError(null);
    try {
      await onDeleteGoal(goalId);
      if (expandedHistoryId === goalId) {
        setExpandedHistoryId(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir item.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(goalId);
        return next;
      });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
          >
            <Target className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Metas e Lista de Desejos
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Acompanhe reservas com aportes, retiradas, histórico e ritmo necessário.
            </p>
          </div>
        </div>

        <div className="flex gap-1.5" role="tablist" aria-label="Tipo de objetivo">
          <button
            type="button"
            role="tab"
            aria-selected={activeKind === 'goal'}
            onClick={() => {
              setActiveKind('goal');
              setActionGoalId(null);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              activeKind === 'goal'
                ? 'bg-sky-600 text-white dark:bg-sky-500'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Target className="h-3.5 w-3.5" strokeWidth={1.75} />
            Metas ({goalCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeKind === 'wishlist'}
            onClick={() => {
              setActiveKind('wishlist');
              setActionGoalId(null);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              activeKind === 'wishlist'
                ? 'bg-sky-600 text-white dark:bg-sky-500'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Gift className="h-3.5 w-3.5" strokeWidth={1.75} />
            Desejos ({wishlistCount})
          </button>
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={
            activeKind === 'goal' ? 'Ex.: Reserva de emergência' : 'Ex.: Notebook novo'
          }
          aria-label="Título da meta ou desejo"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
        />
        <input
          type="text"
          inputMode="decimal"
          required
          value={targetInput}
          onChange={(event) => setTargetInput(event.target.value)}
          placeholder="Valor alvo (R$)"
          aria-label="Valor alvo em reais"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
        />
        <input
          type="text"
          inputMode="decimal"
          value={savedInput}
          onChange={(event) => setSavedInput(event.target.value)}
          placeholder="Já guardado (opc.)"
          aria-label="Valor já guardado opcional"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppDatePicker
          value={targetDate}
          onChange={(event) => setTargetDate(event.target.value)}
          aria-label="Data alvo opcional"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
        />
        <div className="flex justify-end sm:col-span-12">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            {creating
              ? 'Salvando...'
              : activeKind === 'goal'
                ? 'Adicionar meta'
                : 'Adicionar desejo'}
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {filtered.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {activeKind === 'goal'
            ? 'Nenhuma meta financeira cadastrada ainda.'
            : 'Nenhum item na lista de desejos ainda.'}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {filtered.map((goal) => {
            const completed = goal.saved_cents >= goal.target_cents;
            const remainingCents = Math.max(0, goal.target_cents - goal.saved_cents);
            const pace = computeGoalPace(remainingCents, goal.target_date);
            const isActionOpen = actionGoalId === goal.id;
            const isHistoryOpen = expandedHistoryId === goal.id;
            const historyEntries = entriesByGoal[goal.id] ?? [];

            return (
              <div
                key={goal.id}
                className="space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/30"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {goal.title}
                      </h3>
                      {completed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} />
                          Concluída
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatCentsBRL(goal.saved_cents)} de{' '}
                      {formatCentsBRL(goal.target_cents)}
                      {remainingCents > 0
                        ? ` • Faltam ${formatCentsBRL(remainingCents)}`
                        : ''}
                      {goal.target_date
                        ? ` • Alvo: ${formatLocalDatePtBR(goal.target_date)}`
                        : ''}
                    </p>
                    {pace && (
                      <p className="mt-0.5 text-[11px] tabular-nums text-sky-700 dark:text-sky-300">
                        Ritmo necessário: {formatCentsBRL(pace.dailyCents)}/dia •{' '}
                        {formatCentsBRL(pace.weeklyCents)}/sem •{' '}
                        {formatCentsBRL(pace.monthlyCents)}/mês
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!completed && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isActionOpen && actionMode === 'deposit') {
                            setActionGoalId(null);
                          } else {
                            setActionGoalId(goal.id);
                            setActionMode('deposit');
                            setActionAmountInput('');
                            setActionNoteInput('');
                            setError(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-950"
                      >
                        <Plus className="h-3 w-3" strokeWidth={2} />
                        Aportar
                      </button>
                    )}
                    {goal.saved_cents > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isActionOpen && actionMode === 'withdraw') {
                            setActionGoalId(null);
                          } else {
                            setActionGoalId(goal.id);
                            setActionMode('withdraw');
                            setActionAmountInput('');
                            setActionNoteInput('');
                            setError(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Minus className="h-3 w-3" strokeWidth={2} />
                        Retirar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleHistory(goal.id)}
                      aria-expanded={isHistoryOpen}
                      aria-label={`Ver histórico de ${goal.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <History className="h-3 w-3" strokeWidth={1.75} />
                      Histórico
                    </button>
                    <button
                      type="button"
                      disabled={deletingIds.has(goal.id)}
                      onClick={() => void handleDelete(goal.id)}
                      aria-label={`Excluir ${goal.title}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <ProgressBar
                  completed={Math.min(goal.saved_cents, goal.target_cents)}
                  total={goal.target_cents}
                  label={`Progresso de ${goal.title}`}
                  valueLabel={`${formatCentsBRL(goal.saved_cents)} / ${formatCentsBRL(goal.target_cents)} (${
                    goal.target_cents > 0
                      ? Math.min(
                          100,
                          Math.round((goal.saved_cents / goal.target_cents) * 100)
                        )
                      : 0
                  }%)`}
                  barClassName={
                    completed
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : 'bg-sky-600 dark:bg-sky-500'
                  }
                />

                {isActionOpen && (
                  <form
                    onSubmit={(event) => void handleSubmitAction(event, goal.id)}
                    className="flex flex-wrap items-center gap-2 pt-1"
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={actionAmountInput}
                      onChange={(event) => setActionAmountInput(event.target.value)}
                      placeholder={
                        actionMode === 'deposit'
                          ? 'Valor do aporte (ex.: 200,00)'
                          : 'Valor da retirada (ex.: 100,00)'
                      }
                      aria-label={
                        actionMode === 'deposit'
                          ? `Valor do aporte para ${goal.title}`
                          : `Valor da retirada de ${goal.title}`
                      }
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums focus:border-sky-500 focus:outline-none sm:max-w-[180px] dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="text"
                      maxLength={160}
                      value={actionNoteInput}
                      onChange={(event) => setActionNoteInput(event.target.value)}
                      placeholder="Nota opcional"
                      aria-label="Observação da movimentação"
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-sky-500 focus:outline-none sm:max-w-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={submittingAction}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 ${
                        actionMode === 'deposit'
                          ? 'bg-sky-600 hover:bg-sky-700 dark:bg-sky-500'
                          : 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-500'
                      }`}
                    >
                      {submittingAction
                        ? 'Salvando...'
                        : actionMode === 'deposit'
                          ? 'Confirmar aporte'
                          : 'Confirmar retirada'}
                    </button>
                    <button
                      type="button"
                      disabled={submittingAction}
                      onClick={() => setActionGoalId(null)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                  </form>
                )}

                {isHistoryOpen && (
                  <div className="rounded-lg border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    {loadingHistoryId === goal.id ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Carregando movimentações...
                      </p>
                    ) : historyEntries.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Nenhuma movimentação registrada ainda.
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                        {historyEntries.map((entry) => (
                          <li
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                          >
                            <div className="min-w-0">
                              <span
                                className={`font-semibold tabular-nums ${
                                  entry.kind === 'deposit'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {entry.kind === 'deposit' ? '+' : '-'}
                                {formatCentsBRL(entry.amount_cents)}
                              </span>
                              {entry.note && (
                                <span className="ml-2 text-slate-600 dark:text-slate-300">
                                  {entry.note}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 dark:text-slate-500">
                              {formatLocalDatePtBR(entry.created_at.slice(0, 10))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
