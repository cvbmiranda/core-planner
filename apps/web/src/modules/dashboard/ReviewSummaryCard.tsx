import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Lock,
  RefreshCw,
  Repeat,
  ShoppingCart,
  Wallet,
} from 'lucide-react';
import type {
  FinanceSummary,
  HabitLog,
  RecurrenceRule,
} from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';
import { addLocalDays, formatMonthPtBR } from '../../shared/utils/date';
import {
  fetchRecurrenceRules,
  generateRecurrencesApi,
} from '../automation/automation.api';
import { formatCentsBRL } from '../finance/finance.api';
import { ApiError, fetchHabitLogs } from '../habits/habits.api';

type ReviewPeriod = 'week' | 'month';

interface ReviewSummaryCardProps {
  token: string;
  todayKey: string;
  currentMonth: string;
  recentHabitLogs: HabitLog[];
  habitsScheduledToday: number;
  financeSummary: FinanceSummary | null;
  financeVaultLocked: boolean;
  waterMl: number;
  waterGoalMl: number;
  focusMinutesToday: number;
  onRefreshDashboard: () => void;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

export function ReviewSummaryCard({
  token,
  todayKey,
  currentMonth,
  recentHabitLogs,
  habitsScheduledToday,
  financeSummary,
  financeVaultLocked,
  waterMl,
  waterGoalMl,
  focusMinutesToday,
  onRefreshDashboard,
  onNavigate,
  onUnauthorized,
}: ReviewSummaryCardProps) {
  const [period, setPeriod] = useState<ReviewPeriod>('week');
  const [monthLogs, setMonthLogs] = useState<HabitLog[] | null>(null);
  const [rules, setRules] = useState<RecurrenceRule[]>([]);
  const [generating, setGenerating] = useState(false);
  const [genMessage, setGenMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchRecurrenceRules(token)
      .then((loaded) => {
        if (!cancelled) setRules(loaded);
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) {
          onUnauthorized();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  useEffect(() => {
    if (period !== 'month') return;
    let cancelled = false;
    const monthStart = `${currentMonth}-01`;
    fetchHabitLogs(token, monthStart, todayKey)
      .then((logs) => {
        if (!cancelled) setMonthLogs(logs.filter((l) => l.completed));
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) {
          onUnauthorized();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period, token, currentMonth, todayKey, onUnauthorized]);

  const weekStart = addLocalDays(todayKey, -6);

  const habitStats = useMemo(() => {
    const source =
      period === 'month' && monthLogs !== null
        ? monthLogs
        : recentHabitLogs.filter(
            (l) => l.log_date >= weekStart && l.log_date <= todayKey
          );
    const activeDays = new Set(source.map((l) => l.log_date)).size;
    return {
      totalCheckins: source.length,
      activeDays,
      windowDays: period === 'month' ? Number(todayKey.slice(8, 10)) : 7,
    };
  }, [period, monthLogs, recentHabitLogs, weekStart, todayKey]);

  const activeRules = useMemo(() => rules.filter((r) => r.active), [rules]);
  const financeRulesCount = activeRules.filter(
    (r) => r.kind === 'finance_expense' || r.kind === 'finance_income'
  ).length;
  const shoppingRulesCount = activeRules.filter((r) => r.kind === 'shopping_item').length;

  const handleGenerateRecurrences = async () => {
    if (generating) return;
    setGenerating(true);
    setGenMessage(null);
    try {
      const res = await generateRecurrencesApi(token, currentMonth);
      const totalCreated = res.createdTransactions + res.createdShoppingItems;
      invalidateCachePrefix('finance:');
      invalidateCachePrefix('shopping:');
      invalidateCachePrefix('dashboard:');
      setGenMessage(
        totalCreated > 0
          ? `${totalCreated} ocorrência(s) gerada(s) para ${formatMonthPtBR(currentMonth)}.`
          : `Todas as recorrências de ${formatMonthPtBR(currentMonth)} já estavam em dia.`
      );
      onRefreshDashboard();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setGenMessage('Não foi possível gerar as recorrências agora.');
    } finally {
      setGenerating(false);
    }
  };

  const waterPct =
    waterGoalMl > 0 ? Math.min(100, Math.round((waterMl / waterGoalMl) * 100)) : 0;

  return (
    <section
      aria-label="Revisão semanal e mensal e recorrências"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <BarChart3
              className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Revisão e Recorrências
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Panorama resumido de consistência, finanças e regras recorrentes.
          </p>
        </div>

        <div
          role="group"
          aria-label="Período da revisão"
          className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950/60"
        >
          <button
            type="button"
            aria-pressed={period === 'week'}
            onClick={() => setPeriod('week')}
            className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
              period === 'week'
                ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Semana (7d)
          </button>
          <button
            type="button"
            aria-pressed={period === 'month'}
            onClick={() => setPeriod('month')}
            className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
              period === 'month'
                ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Mês ({formatMonthPtBR(currentMonth)})
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* 1. Consistência de hábitos e rotina */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            Consistência ({period === 'week' ? 'últimos 7 dias' : 'no mês'})
          </p>
          <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {habitStats.totalCheckins}{' '}
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              check-ins
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {habitStats.activeDays} de {habitStats.windowDays} dias ativos •{' '}
            {habitsScheduledToday} hábitos hoje.
          </p>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Hidratação hoje: {waterPct}% • Foco hoje: {focusMinutesToday} min.
          </p>
        </div>

        {/* 2. Resumo financeiro do mês */}
        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Finanças ({formatMonthPtBR(currentMonth)})
            </p>
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Abrir
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {financeVaultLocked ? (
            <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Cofre de Finanças ativo. Desbloqueie em Finanças para revisar.</span>
            </div>
          ) : financeSummary ? (
            <div className="mt-2 space-y-1 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Receitas</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {formatCentsBRL(financeSummary.income_cents)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Despesas</span>
                <span className="font-semibold text-rose-700 dark:text-rose-300">
                  {formatCentsBRL(financeSummary.expense_cents)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-200/80 pt-1 dark:border-slate-800">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Saldo
                </span>
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  {formatCentsBRL(financeSummary.balance_cents)}
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Sem lançamentos registrados neste mês.
            </p>
          )}
        </div>

        {/* 3. Recorrências financeiras e compras */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Repeat className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              Recorrências ativas ({activeRules.length})
            </p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => onNavigate('finances')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <Wallet className="h-3 w-3 text-sky-600 dark:text-sky-400" />
                {financeRulesCount} financeiras
              </button>
              <button
                type="button"
                onClick={() => onNavigate('shopping')}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                <ShoppingCart className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                {shoppingRulesCount} compras
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={generating || activeRules.length === 0}
              onClick={() => void handleGenerateRecurrences()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${generating ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {generating ? 'Gerando...' : 'Gerar recorrências do mês'}
            </button>
            {genMessage && (
              <p
                role="status"
                className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                <span>{genMessage}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
