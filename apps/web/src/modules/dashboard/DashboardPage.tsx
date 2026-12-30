import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, CalendarDays } from 'lucide-react';
import type {
  Book,
  FinanceBill,
  FinanceSummary,
  Habit,
  MealEntry,
  QuoteOfTheDay,
} from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
  formatLocalDatePtBR,
  formatMonthPtBR,
  getActiveTimeZone,
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import {
  fetchFinanceBills,
  fetchFinanceSummary,
  formatCentsBRL,
  updateFinanceBillApi,
} from '../finance/finance.api';
import {
  fetchDailyCheckin,
  fetchFocusSessions,
  fetchUrgentTasks,
} from '../focus/focus.api';
import {
  ApiError,
  fetchHabitLogs,
  fetchHabits,
  toggleHabitLogApi,
} from '../habits/habits.api';
import { fetchMeals } from '../meals/meals.api';
import { MEAL_SLOTS } from '../meals/MealSlotForm';
import { fetchQuoteOfTheDay } from '../personal/personal.api';
import { fetchBooks } from '../reading/reading.api';
import { fetchShoppingItems, fetchShoppingLists } from '../shopping/shopping.api';
import {
  fetchFastingSessions,
  fetchWaterLog,
  fetchWorkoutSchedule,
  upsertWaterLogApi,
} from '../wellness/wellness.api';
import { RemindersCard } from '../automation/RemindersCard';
import { IntegrationsHubCard } from '../integrations/IntegrationsHubCard';
import { TodayActionHub } from './TodayActionHub';

interface CardSlot<T> {
  data: T | null;
  error: string | null;
}

interface HabitsSummaryData {
  scheduledToday: number;
  completedToday: number;
  habitsToday: Habit[];
  completedHabitIds: string[];
}

interface FocusSummaryData {
  focusMinutesToday: number;
  pendingUrgencies: number;
  hasCheckinToday: boolean;
}

interface ShoppingSummaryData {
  listTitle: string | null;
  totalItems: number;
  checkedItems: number;
}

interface MealsSummaryData {
  todayMeals: MealEntry[];
}

interface WellnessSummaryData {
  waterMl: number;
  waterGoalMl: number;
  hasActiveFast: boolean;
  todayWorkout: { time: string; split: string | null } | null;
}

interface DashboardSnapshot {
  habits: CardSlot<HabitsSummaryData>;
  focus?: CardSlot<FocusSummaryData>;
  finances: CardSlot<FinanceSummary>;
  upcomingBills?: CardSlot<FinanceBill[]>;
  shopping: CardSlot<ShoppingSummaryData>;
  reading: CardSlot<{ currentBook: Book | null }>;
  meals: CardSlot<MealsSummaryData>;
  wellness?: CardSlot<WellnessSummaryData>;
  personal: CardSlot<QuoteOfTheDay>;
}

function getErrorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

function isUnauthorizedReason(reason: unknown): boolean {
  return reason instanceof ApiError && reason.status === 401;
}

interface DashboardPageProps {
  token: string;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

export function DashboardPage({ token, onNavigate, onUnauthorized }: DashboardPageProps) {
  const activeTimeZone = getActiveTimeZone();
  const todayKey = getLocalTodayKey();
  const currentMonth = todayKey.slice(0, 7);
  const todayDayIndex = getDayOfWeekFromKey(todayKey);
  const cacheKey = `dashboard:${activeTimeZone}:${todayKey}`;

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(() =>
    getCached<DashboardSnapshot>(cacheKey)
  );
  const [loading, setLoading] = useState<boolean>(() => snapshot === null);
  const [togglingHabitIds, setTogglingHabitIds] = useState<Set<string>>(new Set());
  const [payingBillIds, setPayingBillIds] = useState<Set<string>>(new Set());
  const [updatingWater, setUpdatingWater] = useState(false);

  const next7DaysKey = addLocalDays(todayKey, 7);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const results = await Promise.allSettled([
        Promise.all([
          fetchHabits(token, false),
          fetchHabitLogs(token, todayKey, todayKey),
        ]),
        fetchFinanceSummary(token, currentMonth),
        (async () => {
          const lists = await fetchShoppingLists(token);
          if (lists.length === 0) {
            return { listTitle: null, totalItems: 0, checkedItems: 0 };
          }
          const primaryList = lists[0];
          const items = await fetchShoppingItems(token, primaryList.id);
          return {
            listTitle: primaryList.title,
            totalItems: items.length,
            checkedItems: items.filter((item) => item.checked).length,
          };
        })(),
        fetchBooks(token),
        fetchMeals(token),
        fetchQuoteOfTheDay(token, todayKey),
        Promise.all([
          fetchFocusSessions(token, todayKey),
          fetchUrgentTasks(token),
          fetchDailyCheckin(token, todayKey),
        ]),
        Promise.all([
          fetchWaterLog(token, todayKey),
          fetchFastingSessions(token),
          fetchWorkoutSchedule(token).catch(() => null),
        ]),
        fetchFinanceBills(token),
      ]);

      if (cancelled) return;

      for (const res of results) {
        if (res.status === 'rejected' && isUnauthorizedReason(res.reason)) {
          onUnauthorized();
          return;
        }
      }

      const [
        habitsRes,
        financeRes,
        shoppingRes,
        booksRes,
        mealsRes,
        quoteRes,
        focusRes,
        wellnessRes,
        billsRes,
      ] = results;

      const habitsSlot: CardSlot<HabitsSummaryData> =
        habitsRes.status === 'fulfilled'
          ? (() => {
              const [habits, todayLogs] = habitsRes.value;
              const scheduledToday = habits.filter((h) =>
                isScheduledOnDay(h.days_mask, todayDayIndex)
              );
              const completedSet = new Set(
                todayLogs.filter((l) => l.completed).map((l) => l.habit_id)
              );
              const completedToday = scheduledToday.filter((h) =>
                completedSet.has(h.id)
              ).length;
              return {
                data: {
                  scheduledToday: scheduledToday.length,
                  completedToday,
                  habitsToday: scheduledToday,
                  completedHabitIds: Array.from(completedSet),
                },
                error: null,
              };
            })()
          : {
              data: null,
              error: getErrorMessage(
                habitsRes.reason,
                'Não foi possível carregar os hábitos.'
              ),
            };

      const financeSlot: CardSlot<FinanceSummary> =
        financeRes.status === 'fulfilled'
          ? { data: financeRes.value, error: null }
          : {
              data: null,
              error: getErrorMessage(
                financeRes.reason,
                'Não foi possível carregar o resumo financeiro.'
              ),
            };

      const shoppingSlot: CardSlot<ShoppingSummaryData> =
        shoppingRes.status === 'fulfilled'
          ? { data: shoppingRes.value, error: null }
          : {
              data: null,
              error: getErrorMessage(
                shoppingRes.reason,
                'Não foi possível carregar as compras.'
              ),
            };

      const readingSlot: CardSlot<{ currentBook: Book | null }> =
        booksRes.status === 'fulfilled'
          ? {
              data: {
                currentBook:
                  booksRes.value.find((b) => b.status === 'reading') ??
                  booksRes.value[0] ??
                  null,
              },
              error: null,
            }
          : {
              data: null,
              error: getErrorMessage(
                booksRes.reason,
                'Não foi possível carregar a biblioteca.'
              ),
            };

      const mealsSlot: CardSlot<MealsSummaryData> =
        mealsRes.status === 'fulfilled'
          ? {
              data: {
                todayMeals: mealsRes.value.filter(
                  (entry) => entry.day_of_week === todayDayIndex
                ),
              },
              error: null,
            }
          : {
              data: null,
              error: getErrorMessage(
                mealsRes.reason,
                'Não foi possível carregar o cardápio.'
              ),
            };

      const personalSlot: CardSlot<QuoteOfTheDay> =
        quoteRes.status === 'fulfilled'
          ? { data: quoteRes.value, error: null }
          : {
              data: null,
              error: getErrorMessage(
                quoteRes.reason,
                'Não foi possível carregar a frase do dia.'
              ),
            };

      const nextSnapshot: DashboardSnapshot = {
        habits: habitsSlot,
        focus:
          focusRes.status === 'fulfilled'
            ? (() => {
                const [sessions, urgencies, checkin] = focusRes.value;
                return {
                  data: {
                    focusMinutesToday: sessions.reduce(
                      (sum, item) => sum + item.duration_minutes,
                      0
                    ),
                    pendingUrgencies: urgencies.filter((u) => u.completed_at === null)
                      .length,
                    hasCheckinToday: checkin !== null,
                  },
                  error: null,
                };
              })()
            : {
                data: null,
                error: getErrorMessage(
                  focusRes.reason,
                  'Não foi possível carregar foco e urgências.'
                ),
              },
        finances: financeSlot,
        upcomingBills:
          billsRes.status === 'fulfilled'
            ? {
                data: billsRes.value.filter(
                  (b) => b.paid_at === null && b.due_date <= next7DaysKey
                ),
                error: null,
              }
            : {
                data: null,
                error: getErrorMessage(
                  billsRes.reason,
                  'Não foi possível carregar as contas.'
                ),
              },
        shopping: shoppingSlot,
        reading: readingSlot,
        meals: mealsSlot,
        wellness:
          wellnessRes.status === 'fulfilled'
            ? (() => {
                const [waterLog, fastingSessions, workoutSchedule] = wellnessRes.value;
                const todayWorkout =
                  workoutSchedule &&
                  workoutSchedule.enabled &&
                  workoutSchedule.days_mask > 0 &&
                  isScheduledOnDay(workoutSchedule.days_mask, todayDayIndex)
                    ? {
                        time: workoutSchedule.scheduled_time,
                        split: workoutSchedule.day_splits[String(todayDayIndex)] ?? null,
                      }
                    : null;
                return {
                  data: {
                    waterMl: waterLog?.water_ml ?? 0,
                    waterGoalMl: waterLog?.water_goal_ml ?? 2000,
                    hasActiveFast: fastingSessions.some((s) => s.ended_at === null),
                    todayWorkout,
                  },
                  error: null,
                };
              })()
            : {
                data: null,
                error: getErrorMessage(
                  wellnessRes.reason,
                  'Não foi possível carregar hidratação e jejum.'
                ),
              },
        personal: personalSlot,
      };

      setCached(cacheKey, nextSnapshot);
      setSnapshot(nextSnapshot);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    token,
    todayKey,
    next7DaysKey,
    currentMonth,
    todayDayIndex,
    cacheKey,
    onUnauthorized,
  ]);

  const handleToggleHabitToday = async (habitId: string) => {
    if (!snapshot?.habits.data || togglingHabitIds.has(habitId)) return;
    const currentlyDone = snapshot.habits.data.completedHabitIds.includes(habitId);
    setTogglingHabitIds((prev) => new Set(prev).add(habitId));
    try {
      await toggleHabitLogApi(token, habitId, todayKey, !currentlyDone);
      invalidateCachePrefix('habits:');
      invalidateCachePrefix('dashboard:');
      setSnapshot((prev) => {
        if (!prev?.habits.data) return prev;
        const nextSet = new Set(prev.habits.data.completedHabitIds);
        if (currentlyDone) {
          nextSet.delete(habitId);
        } else {
          nextSet.add(habitId);
        }
        const completedToday = prev.habits.data.habitsToday.filter((h) =>
          nextSet.has(h.id)
        ).length;
        const nextSnap: DashboardSnapshot = {
          ...prev,
          habits: {
            ...prev.habits,
            data: {
              ...prev.habits.data,
              completedToday,
              completedHabitIds: Array.from(nextSet),
            },
          },
        };
        setCached(cacheKey, nextSnap);
        return nextSnap;
      });
    } catch (err: unknown) {
      if (isUnauthorizedReason(err)) onUnauthorized();
    } finally {
      setTogglingHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });
    }
  };

  const handleMarkBillPaidToday = async (billId: string) => {
    if (payingBillIds.has(billId)) return;
    setPayingBillIds((prev) => new Set(prev).add(billId));
    try {
      await updateFinanceBillApi(token, billId, { paid: true });
      invalidateCachePrefix('finance:');
      invalidateCachePrefix('dashboard:');
      setSnapshot((prev) => {
        if (!prev?.upcomingBills?.data) return prev;
        const nextSnap: DashboardSnapshot = {
          ...prev,
          upcomingBills: {
            ...prev.upcomingBills,
            data: prev.upcomingBills.data.filter((b) => b.id !== billId),
          },
        };
        setCached(cacheKey, nextSnap);
        return nextSnap;
      });
    } catch (err: unknown) {
      if (isUnauthorizedReason(err)) onUnauthorized();
    } finally {
      setPayingBillIds((prev) => {
        const next = new Set(prev);
        next.delete(billId);
        return next;
      });
    }
  };

  const handleAddWater250Today = async () => {
    if (updatingWater) return;
    const currentMl = snapshot?.wellness?.data?.waterMl ?? 0;
    const goalMl = snapshot?.wellness?.data?.waterGoalMl ?? 2000;
    setUpdatingWater(true);
    try {
      const updated = await upsertWaterLogApi(token, todayKey, {
        water_ml: currentMl + 250,
        water_goal_ml: goalMl,
      });
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
      setSnapshot((prev) => {
        if (!prev) return prev;
        const nextSnap: DashboardSnapshot = {
          ...prev,
          wellness: {
            error: null,
            data: {
              waterMl: updated.water_ml,
              waterGoalMl: updated.water_goal_ml,
              hasActiveFast: prev.wellness?.data?.hasActiveFast ?? false,
              todayWorkout: prev.wellness?.data?.todayWorkout ?? null,
            },
          },
        };
        setCached(cacheKey, nextSnap);
        return nextSnap;
      });
    } catch (err: unknown) {
      if (isUnauthorizedReason(err)) onUnauthorized();
    } finally {
      setUpdatingWater(false);
    }
  };

  const HabitsIcon = MODULE_THEMES.habits.icon;
  const FinanceIcon = MODULE_THEMES.finances.icon;
  const ShoppingIcon = MODULE_THEMES.shopping.icon;
  const ReadingIcon = MODULE_THEMES.reading.icon;
  const MealsIcon = MODULE_THEMES.meals.icon;
  const PersonalIcon = MODULE_THEMES.personal.icon;

  const hasFinanceActivity =
    snapshot?.finances.data !== null &&
    snapshot?.finances.data !== undefined &&
    (snapshot.finances.data.income_cents > 0 ||
      snapshot.finances.data.expense_cents > 0 ||
      snapshot.finances.data.net_worth_cents !== 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Visão Geral</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <CalendarDays
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{formatLocalDatePtBR(todayKey)}</span>
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${MODULE_THEMES.home.badge}`}
        >
          {formatMonthPtBR(currentMonth)}
        </span>
      </div>

      {loading && !snapshot ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando resumo...
        </div>
      ) : snapshot ? (
        <>
          <IntegrationsHubCard token={token} onUnauthorized={onUnauthorized} />

          <TodayActionHub
            todayKey={todayKey}
            habitsToday={snapshot.habits.data?.habitsToday ?? []}
            completedHabitIds={new Set(snapshot.habits.data?.completedHabitIds ?? [])}
            togglingHabitIds={togglingHabitIds}
            onToggleHabit={(habitId) => void handleToggleHabitToday(habitId)}
            upcomingBills={snapshot.upcomingBills?.data ?? []}
            payingBillIds={payingBillIds}
            onMarkBillPaid={(billId) => void handleMarkBillPaidToday(billId)}
            waterMl={snapshot.wellness?.data?.waterMl ?? 0}
            waterGoalMl={snapshot.wellness?.data?.waterGoalMl ?? 2000}
            updatingWater={updatingWater}
            hasActiveFast={snapshot.wellness?.data?.hasActiveFast ?? false}
            todayWorkout={snapshot.wellness?.data?.todayWorkout ?? null}
            onAddWater250={() => void handleAddWater250Today()}
            todayMeals={snapshot.meals.data?.todayMeals ?? []}
            currentBook={snapshot.reading.data?.currentBook ?? null}
            onNavigate={onNavigate}
          />

          <RemindersCard token={token} onUnauthorized={onUnauthorized} />

          {/* Compact KPI Strip */}
          <section
            aria-label="Indicadores rápidos"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className={`flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardHoverBorder}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
              >
                <HabitsIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Hábitos hoje
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {snapshot.habits.data
                    ? `${snapshot.habits.data.completedToday}/${snapshot.habits.data.scheduledToday}`
                    : '—'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className={`flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.finances.cardHoverBorder}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
              >
                <FinanceIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Saldo do mês
                </p>
                <p
                  className={`truncate text-sm font-semibold tabular-nums ${
                    snapshot.finances.data && snapshot.finances.data.balance_cents < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : ''
                  }`}
                >
                  {snapshot.finances.data
                    ? formatCentsBRL(snapshot.finances.data.balance_cents)
                    : '—'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('shopping')}
              className={`flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.shopping.cardHoverBorder}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.shopping.iconPill}`}
              >
                <ShoppingIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  No carrinho
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {snapshot.shopping.data
                    ? `${snapshot.shopping.data.checkedItems}/${snapshot.shopping.data.totalItems}`
                    : '—'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('meals')}
              className={`flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-left shadow-xs transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.meals.cardHoverBorder}`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
              >
                <MealsIcon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Refeições hoje
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {snapshot.meals.data
                    ? `${snapshot.meals.data.todayMeals.length}/${MEAL_SLOTS.length}`
                    : '—'}
                </p>
              </div>
            </button>
          </section>

          {/* 6 Module Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* 1. Hábitos */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardTopBorder} ${MODULE_THEMES.habits.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
                    >
                      <HabitsIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Hábitos
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.habits.badge}`}
                  >
                    Hoje
                  </span>
                </div>

                {snapshot.habits.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.habits.error}</span>
                  </p>
                ) : snapshot.habits.data && snapshot.habits.data.scheduledToday > 0 ? (
                  <div className="mt-4">
                    <ProgressBar
                      completed={snapshot.habits.data.completedToday}
                      total={snapshot.habits.data.scheduledToday}
                      label="Concluídos hoje"
                      barClassName={MODULE_THEMES.habits.progressBar}
                    />
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Nenhum hábito programado para hoje. Crie sua rotina para acompanhar
                    sua consistência.
                  </p>
                )}

                {snapshot.focus?.data && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
                    <span>
                      Foco:{' '}
                      <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                        {snapshot.focus.data.focusMinutesToday}m
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Urgências:{' '}
                      <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                        {snapshot.focus.data.pendingUrgencies}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Check-in:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {snapshot.focus.data.hasCheckinToday ? 'Feito' : 'Pendente'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>
                  {snapshot.habits.data?.scheduledToday === 0
                    ? 'Criar primeiro hábito'
                    : 'Abrir Hábitos'}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>

            {/* 2. Finanças */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.finances.cardTopBorder} ${MODULE_THEMES.finances.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
                    >
                      <FinanceIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Finanças
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.finances.badge}`}
                  >
                    {formatMonthPtBR(snapshot.finances.data?.month ?? currentMonth)}
                  </span>
                </div>

                {snapshot.finances.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.finances.error}</span>
                  </p>
                ) : !hasFinanceActivity || !snapshot.finances.data ? (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Nenhuma transação registrada neste mês. Lance receitas e despesas para
                    acompanhar seu saldo.
                  </p>
                ) : (
                  <>
                    <dl className="mt-4 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-xs text-slate-500 dark:text-slate-400">
                          Receitas
                        </dt>
                        <dd className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatCentsBRL(snapshot.finances.data.income_cents)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-xs text-slate-500 dark:text-slate-400">
                          Gastos
                        </dt>
                        <dd className="font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                          {formatCentsBRL(snapshot.finances.data.expense_cents)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                        <dt className="text-xs font-medium text-slate-600 dark:text-slate-300">
                          Saldo
                        </dt>
                        <dd
                          className={`font-semibold tabular-nums ${
                            snapshot.finances.data.balance_cents >= 0
                              ? 'text-sky-600 dark:text-sky-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatCentsBRL(snapshot.finances.data.balance_cents)}
                        </dd>
                      </div>
                      {snapshot.finances.data.score.value !== null && (
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-xs text-slate-500 dark:text-slate-400">
                            Score do mês
                          </dt>
                          <dd className="text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                            {snapshot.finances.data.score.value}/100
                          </dd>
                        </div>
                      )}
                    </dl>
                    {snapshot.finances.data.alerts.length > 0 && (
                      <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">
                        {snapshot.finances.data.alerts.length}{' '}
                        {snapshot.finances.data.alerts.length === 1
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
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>
                  {!hasFinanceActivity ? 'Registrar transação' : 'Abrir Finanças'}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>

            {/* 3. Compras */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.shopping.cardTopBorder} ${MODULE_THEMES.shopping.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.shopping.iconPill}`}
                    >
                      <ShoppingIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Compras
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.shopping.badge}`}
                  >
                    {snapshot.shopping.data?.listTitle ?? 'Mercado'}
                  </span>
                </div>

                {snapshot.shopping.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.shopping.error}</span>
                  </p>
                ) : snapshot.shopping.data && snapshot.shopping.data.totalItems > 0 ? (
                  <div className="mt-4">
                    <ProgressBar
                      completed={snapshot.shopping.data.checkedItems}
                      total={snapshot.shopping.data.totalItems}
                      label="Itens no carrinho"
                      barClassName={MODULE_THEMES.shopping.progressBar}
                    />
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Sua lista de compras está vazia. Adicione itens por categoria para
                    organizar ida ao mercado.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('shopping')}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>
                  {snapshot.shopping.data?.totalItems === 0
                    ? 'Montar lista de compras'
                    : 'Abrir Compras'}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>

            {/* 4. Leitura */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.reading.cardTopBorder} ${MODULE_THEMES.reading.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.reading.iconPill}`}
                    >
                      <ReadingIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Mídia &amp; Lazer
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.reading.badge}`}
                  >
                    Biblioteca
                  </span>
                </div>

                {snapshot.reading.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.reading.error}</span>
                  </p>
                ) : snapshot.reading.data?.currentBook ? (
                  <div className="mt-3 space-y-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {snapshot.reading.data.currentBook.title}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {snapshot.reading.data.currentBook.author}
                      </p>
                    </div>
                    <ProgressBar
                      completed={snapshot.reading.data.currentBook.current_page}
                      total={snapshot.reading.data.currentBook.total_pages}
                      label="Páginas lidas"
                      barClassName={MODULE_THEMES.reading.progressBar}
                    />
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Nenhum livro em andamento. Cadastre sua leitura atual para acompanhar
                    ritmo e citações.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('reading')}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>
                  {!snapshot.reading.data?.currentBook
                    ? 'Adicionar livro'
                    : 'Abrir Mídia & Lazer'}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>

            {/* 5. Alimentação */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.meals.cardTopBorder} ${MODULE_THEMES.meals.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
                    >
                      <MealsIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Saúde
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.meals.badge}`}
                  >
                    Bem-estar
                  </span>
                </div>

                {snapshot.meals.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.meals.error}</span>
                  </p>
                ) : snapshot.meals.data && snapshot.meals.data.todayMeals.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {snapshot.meals.data.todayMeals.slice(0, 3).map((meal) => {
                      const slotLabel =
                        MEAL_SLOTS.find((s) => s.slot === meal.meal_slot)?.label ??
                        meal.meal_slot;
                      return (
                        <li
                          key={meal.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="shrink-0 font-medium text-slate-500 dark:text-slate-400">
                            {slotLabel}
                          </span>
                          <span className="truncate text-slate-800 dark:text-slate-200">
                            {meal.title}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Nenhuma refeição definida para hoje. Planeje seu cardápio semanal por
                    horário.
                  </p>
                )}

                {snapshot.wellness?.data && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
                    <span>
                      Água:{' '}
                      <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                        {snapshot.wellness.data.waterMl}/
                        {snapshot.wellness.data.waterGoalMl} ml
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Jejum:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {snapshot.wellness.data.hasActiveFast ? 'Ativo' : 'Inativo'}
                      </strong>
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('meals')}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>
                  {snapshot.meals.data?.todayMeals.length === 0
                    ? 'Montar cardápio'
                    : 'Abrir Saúde'}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>

            {/* 6. Pessoal / Frase do Dia */}
            <section
              className={`flex min-w-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.personal.cardTopBorder} ${MODULE_THEMES.personal.cardHoverBorder}`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.personal.iconPill}`}
                    >
                      <PersonalIcon
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </span>
                    <h2 className="truncate text-base font-semibold tracking-tight">
                      Frase do Dia
                    </h2>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MODULE_THEMES.personal.badge}`}
                  >
                    Pessoal
                  </span>
                </div>

                {snapshot.personal.error ? (
                  <p className="mt-3 flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{snapshot.personal.error}</span>
                  </p>
                ) : snapshot.personal.data ? (
                  <div className="mt-3 space-y-1.5">
                    <p className="line-clamp-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      "{snapshot.personal.data.text}"
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      — {snapshot.personal.data.title}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    Registre suas motivações e afirmações para personalizar sua frase
                    diária.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onNavigate('personal')}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Abrir Pessoal</span>
                <ArrowRight
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
