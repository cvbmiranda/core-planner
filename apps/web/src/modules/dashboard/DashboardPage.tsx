import { useEffect, useState } from 'react';
import type { Book, FinanceSummary } from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { getCached, setCached } from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  formatMonthPtBR,
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import { fetchFinanceSummary, formatCentsBRL } from '../finance/finance.api';
import { ApiError, fetchHabitLogs, fetchHabits } from '../habits/habits.api';
import { fetchBooks } from '../reading/reading.api';
import { fetchShoppingItems, fetchShoppingLists } from '../shopping/shopping.api';

interface DashboardSnapshot {
  habitsScheduledToday: number;
  habitsCompletedToday: number;
  finance: FinanceSummary;
  shoppingListTitle: string | null;
  shoppingTotalItems: number;
  shoppingCheckedItems: number;
  currentBook: Book | null;
}

interface DashboardPageProps {
  token: string;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

export function DashboardPage({ token, onNavigate, onUnauthorized }: DashboardPageProps) {
  const todayKey = getLocalTodayKey();
  const currentMonth = todayKey.slice(0, 7);
  const cacheKey = `dashboard:${todayKey}`;

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(() =>
    getCached<DashboardSnapshot>(cacheKey)
  );
  const [loading, setLoading] = useState<boolean>(() => snapshot === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [habits, todayLogs, finance, lists, books] = await Promise.all([
          fetchHabits(token, false),
          fetchHabitLogs(token, todayKey, todayKey),
          fetchFinanceSummary(token, currentMonth),
          fetchShoppingLists(token),
          fetchBooks(token),
        ]);

        const dayOfWeek = getDayOfWeekFromKey(todayKey);
        const scheduledToday = habits.filter((h) =>
          isScheduledOnDay(h.days_mask, dayOfWeek)
        );
        const completedSet = new Set(
          todayLogs.filter((l) => l.completed).map((l) => l.habit_id)
        );
        const completedToday = scheduledToday.filter((h) =>
          completedSet.has(h.id)
        ).length;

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

        const currentBook = books.find((b) => b.status === 'reading') ?? books[0] ?? null;

        const nextSnapshot: DashboardSnapshot = {
          habitsScheduledToday: scheduledToday.length,
          habitsCompletedToday: completedToday,
          finance,
          shoppingListTitle,
          shoppingTotalItems,
          shoppingCheckedItems,
          currentBook,
        };

        if (!cancelled) {
          setError(null);
          setCached(cacheKey, nextSnapshot);
          setSnapshot(nextSnapshot);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Não foi possível carregar o resumo.'
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, currentMonth, cacheKey, onUnauthorized]);

  const hasFinanceActivity =
    snapshot !== null &&
    (snapshot.finance.income_cents > 0 ||
      snapshot.finance.expense_cents > 0 ||
      snapshot.finance.net_worth_cents !== 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Visão Geral</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatLocalDatePtBR(todayKey)}
          </p>
        </div>
        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
          {formatMonthPtBR(currentMonth)}
        </span>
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Hábitos */}
          <section
            className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardTopBorder}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight">
                  Hábitos de Hoje
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.habits.badge}`}
                >
                  Rotina
                </span>
              </div>
              {snapshot.habitsScheduledToday === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Nenhum hábito programado para hoje. Crie sua rotina diária para
                  acompanhar sua consistência.
                </p>
              ) : (
                <div className="mt-4">
                  <ProgressBar
                    completed={snapshot.habitsCompletedToday}
                    total={snapshot.habitsScheduledToday}
                    label="Concluídos hoje"
                    barClassName={MODULE_THEMES.habits.progressBar}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {snapshot.habitsScheduledToday === 0
                ? 'Criar primeiro hábito'
                : 'Abrir Hábitos'}
            </button>
          </section>

          {/* Finanças */}
          <section
            className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.finances.cardTopBorder}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight">
                  Finanças
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.finances.badge}`}
                >
                  {formatMonthPtBR(snapshot.finance.month)}
                </span>
              </div>
              {!hasFinanceActivity ? (
                <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Nenhuma transação registrada neste mês. Lance receitas e despesas para
                  acompanhar seu saldo.
                </p>
              ) : (
                <>
                  <dl className="mt-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Receitas
                      </dt>
                      <dd className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCentsBRL(snapshot.finance.income_cents)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-xs text-slate-500 dark:text-slate-400">
                        Gastos
                      </dt>
                      <dd className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                        {formatCentsBRL(snapshot.finance.expense_cents)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                      <dt className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Saldo do mês
                      </dt>
                      <dd
                        className={`font-semibold tabular-nums ${
                          snapshot.finance.balance_cents >= 0
                            ? 'text-sky-600 dark:text-sky-400'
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
                      {snapshot.finance.alerts.length === 1
                        ? 'alerta ativo'
                        : 'alertas ativos'}
                    </p>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {!hasFinanceActivity ? 'Registrar primeira transação' : 'Abrir Finanças'}
            </button>
          </section>

          {/* Compras */}
          <section
            className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.shopping.cardTopBorder}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight">
                  Compras
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.shopping.badge}`}
                >
                  {snapshot.shoppingListTitle ?? 'Mercado'}
                </span>
              </div>
              {snapshot.shoppingTotalItems === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Sua lista de compras está vazia. Adicione itens por categoria para
                  organizar ida ao mercado.
                </p>
              ) : (
                <div className="mt-4">
                  <ProgressBar
                    completed={snapshot.shoppingCheckedItems}
                    total={snapshot.shoppingTotalItems}
                    label="Itens no carrinho"
                    barClassName={MODULE_THEMES.shopping.progressBar}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {snapshot.shoppingTotalItems === 0
                ? 'Montar lista de compras'
                : 'Abrir Compras'}
            </button>
          </section>

          {/* Leitura */}
          <section
            className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder}`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight">
                  Leitura Atual
                </h2>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.reading.badge}`}
                >
                  Biblioteca
                </span>
              </div>
              {!snapshot.currentBook ? (
                <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Nenhum livro em andamento. Cadastre sua leitura atual para acompanhar
                  ritmo e citações.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {snapshot.currentBook.title}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {snapshot.currentBook.author}
                    </p>
                  </div>
                  <ProgressBar
                    completed={snapshot.currentBook.current_page}
                    total={snapshot.currentBook.total_pages}
                    label="Páginas lidas"
                    barClassName={MODULE_THEMES.reading.progressBar}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reading')}
              className="mt-5 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {!snapshot.currentBook ? 'Adicionar livro' : 'Abrir Leitura'}
            </button>
          </section>
        </div>
      ) : null}
    </div>
  );
}
