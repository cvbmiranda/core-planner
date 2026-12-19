import { useCallback, useEffect, useState } from 'react';
import type { FinanceSummary } from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { getCached, setCached } from '../../shared/cache/memoryCache';
import {
  formatLocalDatePtBR,
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import { fetchFinanceSummary, formatCentsBRL } from '../finance/finance.api';
import { ApiError, fetchHabitLogs, fetchHabits } from '../habits/habits.api';
import { fetchShoppingItems, fetchShoppingLists } from '../shopping/shopping.api';

interface DashboardSnapshot {
  habitsScheduledToday: number;
  habitsCompletedToday: number;
  finance: FinanceSummary;
  shoppingListTitle: string | null;
  shoppingTotalItems: number;
  shoppingCheckedItems: number;
}

interface DashboardPageProps {
  token: string;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

export function DashboardPage({
  token,
  onNavigate,
  onUnauthorized,
}: DashboardPageProps) {
  const todayKey = getLocalTodayKey();
  const currentMonth = todayKey.slice(0, 7);
  const cacheKey = `dashboard:${todayKey}`;

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(() =>
    getCached<DashboardSnapshot>(cacheKey)
  );
  const [loading, setLoading] = useState<boolean>(() => snapshot === null);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const [habits, todayLogs, finance, lists] = await Promise.all([
        fetchHabits(token, false),
        fetchHabitLogs(token, todayKey, todayKey),
        fetchFinanceSummary(token, currentMonth),
        fetchShoppingLists(token),
      ]);

      const dayOfWeek = getDayOfWeekFromKey(todayKey);
      const scheduledToday = habits.filter((h) => isScheduledOnDay(h.days_mask, dayOfWeek));
      const completedSet = new Set(
        todayLogs.filter((l) => l.completed).map((l) => l.habit_id)
      );
      const completedToday = scheduledToday.filter((h) => completedSet.has(h.id)).length;

      let shoppingListTitle: string | null = null;
      let shoppingTotalItems = 0;
      let shoppingCheckedItems = 0;

      if (lists.length > 0) {
        const primaryList = lists[0];
        shoppingListTitle = primaryList.title;
        const items = await fetchShoppingItems(token, primaryList.id);
        shoppingTotalItems = items.length;
        shoppingCheckedItems = items.filter((item) => item.checked).length;
      }

      const nextSnapshot: DashboardSnapshot = {
        habitsScheduledToday: scheduledToday.length,
        habitsCompletedToday: completedToday,
        finance,
        shoppingListTitle,
        shoppingTotalItems,
        shoppingCheckedItems,
      };

      setCached(cacheKey, nextSnapshot);
      setSnapshot(nextSnapshot);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o resumo.');
    } finally {
      setLoading(false);
    }
  }, [token, todayKey, currentMonth, cacheKey, onUnauthorized]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Visão Geral</h1>
        <p className="text-sm capitalize text-slate-500 dark:text-slate-400">
          {formatLocalDatePtBR(todayKey)}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading && !snapshot ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando resumo...
        </div>
      ) : snapshot ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Hábitos */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">Hábitos de Hoje</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  Rotina
                </span>
              </div>
              <div className="mt-4">
                <ProgressBar
                  completed={snapshot.habitsCompletedToday}
                  total={snapshot.habitsScheduledToday}
                  label="Concluídos hoje"
                />
              </div>
              {snapshot.habitsScheduledToday === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum hábito programado para hoje.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Abrir Hábitos
            </button>
          </section>

          {/* Finanças */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">Finanças do Mês</h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {snapshot.finance.month}
                </span>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Receitas</dt>
                  <dd className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatCentsBRL(snapshot.finance.income_cents)}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Gastos</dt>
                  <dd className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {formatCentsBRL(snapshot.finance.expense_cents)}
                  </dd>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                  <dt className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Saldo
                  </dt>
                  <dd
                    className={`font-semibold tabular-nums ${
                      snapshot.finance.balance_cents >= 0
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatCentsBRL(snapshot.finance.balance_cents)}
                  </dd>
                </div>
              </dl>
              {snapshot.finance.alerts.length > 0 && (
                <p className="mt-2.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  {snapshot.finance.alerts.length}{' '}
                  {snapshot.finance.alerts.length === 1 ? 'alerta ativo' : 'alertas ativos'}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Abrir Finanças
            </button>
          </section>

          {/* Compras */}
          <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold tracking-tight">Compras</h2>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                  {snapshot.shoppingListTitle ?? 'Sem lista'}
                </span>
              </div>
              <div className="mt-4">
                <ProgressBar
                  completed={snapshot.shoppingCheckedItems}
                  total={snapshot.shoppingTotalItems}
                  label="Itens no carrinho"
                />
              </div>
              {snapshot.shoppingTotalItems === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum item na lista de compras.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Abrir Compras
            </button>
          </section>
        </div>
      ) : null}
    </div>
  );
}
