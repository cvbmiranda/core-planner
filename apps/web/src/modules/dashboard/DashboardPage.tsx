import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  Book,
  CreateReminderRequest,
  CreateUrgentTaskRequest,
  FinanceBill,
  FinanceSummary,
  Habit,
  HabitLog,
  MealEntry,
  QuoteOfTheDay,
  Reminder,
  StudyGoal,
  UpdateUrgentTaskRequest,
  UrgentTask,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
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
  createReminderApi,
  deleteReminderApi,
  fetchReminders,
  updateReminderApi,
} from '../automation/automation.api';
import {
  createUrgentTaskApi,
  deleteUrgentTaskApi,
  fetchDailyCheckin,
  fetchFocusSessions,
  fetchStudyGoals,
  fetchUrgentTasks,
  updateUrgentTaskApi,
} from '../focus/focus.api';
import { AgendaCalendarCard } from './AgendaCalendarCard';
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
import { BalanceIndicatorsCard } from './BalanceIndicatorsCard';
import { EditorialDayBanner } from './EditorialDayBanner';
import { GreetingHeader } from './GreetingHeader';
import { HabitTilesCard } from './HabitTilesCard';
import { QuickCaptureCard } from './QuickCaptureCard';
import { ReviewSummaryCard } from './ReviewSummaryCard';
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
  recentLogs: HabitLog[];
}

interface FocusSummaryData {
  focusMinutesToday: number;
  pendingUrgencies: number;
  hasCheckinToday: boolean;
  urgencies: UrgentTask[];
  studyGoals: StudyGoal[];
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
  workoutSchedule: WorkoutSchedule | null;
}

interface DashboardSnapshot {
  habits: CardSlot<HabitsSummaryData>;
  focus?: CardSlot<FocusSummaryData>;
  finances: CardSlot<FinanceSummary>;
  upcomingBills?: CardSlot<FinanceBill[]>;
  allBills?: CardSlot<FinanceBill[]>;
  reminders?: CardSlot<Reminder[]>;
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
  userName?: string | null;
  financeVaultLocked?: boolean;
  onNavigate: (section: NavSection) => void;
  onUnauthorized: () => void;
}

export function DashboardPage({
  token,
  userName,
  financeVaultLocked = false,
  onNavigate,
  onUnauthorized,
}: DashboardPageProps) {
  const activeTimeZone = getActiveTimeZone();
  const todayKey = getLocalTodayKey();
  const currentMonth = todayKey.slice(0, 7);
  const todayDayIndex = getDayOfWeekFromKey(todayKey);
  const cacheKey = `dashboard:${activeTimeZone}:${todayKey}:${financeVaultLocked ? 'locked' : 'open'}`;

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(() =>
    getCached<DashboardSnapshot>(cacheKey)
  );
  const [loading, setLoading] = useState<boolean>(() => snapshot === null);
  const [togglingHabitIds, setTogglingHabitIds] = useState<Set<string>>(new Set());
  const [pausedHabitIds, setPausedHabitIds] = useState<Set<string>>(() => {
    try {
      const raw = window.localStorage.getItem(`core-planner:paused-habits:${todayKey}`);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
        : new Set();
    } catch {
      return new Set();
    }
  });
  const [payingBillIds, setPayingBillIds] = useState<Set<string>>(new Set());
  const [updatingWater, setUpdatingWater] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const handleTogglePauseHabit = (habitId: string) => {
    setPausedHabitIds((prev) => {
      const next = new Set(prev);
      if (next.has(habitId)) {
        next.delete(habitId);
      } else {
        next.add(habitId);
      }
      try {
        window.localStorage.setItem(
          `core-planner:paused-habits:${todayKey}`,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  const next7DaysKey = addLocalDays(todayKey, 7);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const results = await Promise.allSettled([
        Promise.all([
          fetchHabits(token, false),
          fetchHabitLogs(token, addLocalDays(todayKey, -13), todayKey),
        ]),
        financeVaultLocked
          ? Promise.resolve<FinanceSummary | null>(null)
          : fetchFinanceSummary(token, currentMonth),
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
          fetchStudyGoals(token).catch(() => []),
        ]),
        Promise.all([
          fetchWaterLog(token, todayKey),
          fetchFastingSessions(token),
          fetchWorkoutSchedule(token).catch(() => null),
        ]),
        financeVaultLocked
          ? Promise.resolve<FinanceBill[]>([])
          : fetchFinanceBills(token),
        fetchReminders(token).catch(() => []),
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
        remindersRes,
      ] = results;

      const habitsSlot: CardSlot<HabitsSummaryData> =
        habitsRes.status === 'fulfilled'
          ? (() => {
              const [habits, rangeLogs] = habitsRes.value;
              const scheduledToday = habits.filter((h) =>
                isScheduledOnDay(h.days_mask, todayDayIndex)
              );
              const completedLogs = rangeLogs.filter((l) => l.completed);
              const completedSet = new Set(
                completedLogs
                  .filter((l) => l.log_date === todayKey)
                  .map((l) => l.habit_id)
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
                  recentLogs: completedLogs,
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
                const [sessions, urgencies, checkin, studyGoals] = focusRes.value;
                return {
                  data: {
                    focusMinutesToday: sessions.reduce(
                      (sum, item) => sum + item.duration_minutes,
                      0
                    ),
                    pendingUrgencies: urgencies.filter((u) => u.completed_at === null)
                      .length,
                    hasCheckinToday: checkin !== null,
                    urgencies,
                    studyGoals,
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
        allBills:
          billsRes.status === 'fulfilled'
            ? { data: billsRes.value, error: null }
            : { data: [], error: null },
        reminders:
          remindersRes.status === 'fulfilled'
            ? { data: remindersRes.value, error: null }
            : { data: [], error: null },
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
                    workoutSchedule,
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
    financeVaultLocked,
    refreshTick,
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
              workoutSchedule: prev.wellness?.data?.workoutSchedule ?? null,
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

  const handleCreateUrgency = async (payload: CreateUrgentTaskRequest) => {
    const created = await createUrgentTaskApi(token, payload);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
    setSnapshot((prev) => {
      if (!prev?.focus?.data) return prev;
      const nextUrgencies = [created, ...prev.focus.data.urgencies];
      const nextSnap: DashboardSnapshot = {
        ...prev,
        focus: {
          error: null,
          data: {
            ...prev.focus.data,
            urgencies: nextUrgencies,
            pendingUrgencies: nextUrgencies.filter((u) => u.completed_at === null).length,
          },
        },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const handleUpdateUrgency = async (
    taskId: string,
    payload: UpdateUrgentTaskRequest
  ) => {
    const updated = await updateUrgentTaskApi(token, taskId, payload);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
    setSnapshot((prev) => {
      if (!prev?.focus?.data) return prev;
      const nextUrgencies = prev.focus.data.urgencies.map((t) =>
        t.id === taskId ? updated : t
      );
      const nextSnap: DashboardSnapshot = {
        ...prev,
        focus: {
          error: null,
          data: {
            ...prev.focus.data,
            urgencies: nextUrgencies,
            pendingUrgencies: nextUrgencies.filter((u) => u.completed_at === null).length,
          },
        },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const handleDeleteUrgency = async (taskId: string) => {
    await deleteUrgentTaskApi(token, taskId);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
    setSnapshot((prev) => {
      if (!prev?.focus?.data) return prev;
      const nextUrgencies = prev.focus.data.urgencies.filter((t) => t.id !== taskId);
      const nextSnap: DashboardSnapshot = {
        ...prev,
        focus: {
          error: null,
          data: {
            ...prev.focus.data,
            urgencies: nextUrgencies,
            pendingUrgencies: nextUrgencies.filter((u) => u.completed_at === null).length,
          },
        },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const handleCreateReminder = async (payload: CreateReminderRequest) => {
    const created = await createReminderApi(token, payload);
    setSnapshot((prev) => {
      if (!prev) return prev;
      const nextReminders = [created, ...(prev.reminders?.data ?? [])];
      const nextSnap: DashboardSnapshot = {
        ...prev,
        reminders: { error: null, data: nextReminders },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const handleToggleReminderDone = async (reminder: Reminder) => {
    const nextStatus = reminder.status === 'done' ? 'pending' : 'done';
    const updated = await updateReminderApi(token, reminder.id, { status: nextStatus });
    setSnapshot((prev) => {
      if (!prev) return prev;
      const nextReminders = (prev.reminders?.data ?? []).map((r) =>
        r.id === reminder.id ? updated : r
      );
      const nextSnap: DashboardSnapshot = {
        ...prev,
        reminders: { error: null, data: nextReminders },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const handleDeleteReminder = async (reminderId: string) => {
    await deleteReminderApi(token, reminderId);
    setSnapshot((prev) => {
      if (!prev) return prev;
      const nextReminders = (prev.reminders?.data ?? []).filter(
        (r) => r.id !== reminderId
      );
      const nextSnap: DashboardSnapshot = {
        ...prev,
        reminders: { error: null, data: nextReminders },
      };
      setCached(cacheKey, nextSnap);
      return nextSnap;
    });
  };

  const HabitsIcon = MODULE_THEMES.habits.icon;
  const FinanceIcon = MODULE_THEMES.finances.icon;
  const ShoppingIcon = MODULE_THEMES.shopping.icon;
  const MealsIcon = MODULE_THEMES.meals.icon;
  const PersonalIcon = MODULE_THEMES.personal.icon;

  return (
    <div className="space-y-6">
      <GreetingHeader token={token} userName={userName} todayKey={todayKey} />

      {loading && !snapshot ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando resumo...
        </div>
      ) : snapshot ? (
        <>
          <EditorialDayBanner
            habitsTotal={snapshot.habits.data?.scheduledToday ?? 0}
            habitsDone={snapshot.habits.data?.completedToday ?? 0}
            habitsPaused={
              snapshot.habits.data
                ? snapshot.habits.data.habitsToday.filter(
                    (h) =>
                      pausedHabitIds.has(h.id) &&
                      !snapshot.habits.data?.completedHabitIds.includes(h.id)
                  ).length
                : 0
            }
            waterMl={snapshot.wellness?.data?.waterMl ?? 0}
            waterGoalMl={snapshot.wellness?.data?.waterGoalMl ?? 2000}
            mealsCount={snapshot.meals.data?.todayMeals.length ?? 0}
            focusMinutes={snapshot.focus?.data?.focusMinutesToday ?? 0}
          />

          <QuickCaptureCard
            token={token}
            todayKey={todayKey}
            financeVaultLocked={financeVaultLocked}
            onCaptured={() => setRefreshTick((t) => t + 1)}
            onNavigate={onNavigate}
            onUnauthorized={onUnauthorized}
          />

          <IntegrationsHubCard token={token} onUnauthorized={onUnauthorized} />

          {/* Indicadores rápidos */}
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
                    !financeVaultLocked &&
                    snapshot.finances.data &&
                    snapshot.finances.data.balance_cents < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : ''
                  }`}
                >
                  {financeVaultLocked
                    ? 'Cofre ativo'
                    : snapshot.finances.data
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

          {/* Azulejos de hábitos com sequência e pausa sem quebrar o histórico */}
          <HabitTilesCard
            todayKey={todayKey}
            habitsToday={snapshot.habits.data?.habitsToday ?? []}
            recentLogs={snapshot.habits.data?.recentLogs ?? []}
            completedHabitIds={new Set(snapshot.habits.data?.completedHabitIds ?? [])}
            pausedHabitIds={pausedHabitIds}
            togglingHabitIds={togglingHabitIds}
            onToggleHabit={(habitId) => void handleToggleHabitToday(habitId)}
            onTogglePauseHabit={handleTogglePauseHabit}
            onNavigate={onNavigate}
          />

          {/* Agenda e Calendário (estilo iOS com visão mensal + timeline do dia) */}
          <AgendaCalendarCard
            urgencies={snapshot.focus?.data?.urgencies ?? []}
            reminders={snapshot.reminders?.data ?? []}
            bills={
              financeVaultLocked
                ? []
                : (snapshot.allBills?.data ?? snapshot.upcomingBills?.data ?? [])
            }
            studyGoals={snapshot.focus?.data?.studyGoals ?? []}
            workoutSchedule={snapshot.wellness?.data?.workoutSchedule ?? null}
            onCreateTask={handleCreateUrgency}
            onUpdateTask={handleUpdateUrgency}
            onDeleteTask={handleDeleteUrgency}
            onCreateReminder={handleCreateReminder}
            onToggleReminderDone={handleToggleReminderDone}
            onDeleteReminder={handleDeleteReminder}
          />

          <TodayActionHub
            todayKey={todayKey}
            habitsToday={snapshot.habits.data?.habitsToday ?? []}
            completedHabitIds={new Set(snapshot.habits.data?.completedHabitIds ?? [])}
            togglingHabitIds={togglingHabitIds}
            onToggleHabit={(habitId) => void handleToggleHabitToday(habitId)}
            upcomingBills={financeVaultLocked ? [] : (snapshot.upcomingBills?.data ?? [])}
            financeVaultLocked={financeVaultLocked}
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

          <BalanceIndicatorsCard
            waterMl={snapshot.wellness?.data?.waterMl ?? 0}
            waterGoalMl={snapshot.wellness?.data?.waterGoalMl ?? 2000}
            mealsCount={snapshot.meals.data?.todayMeals.length ?? 0}
            focusMinutesToday={snapshot.focus?.data?.focusMinutesToday ?? 0}
            hasActiveBook={Boolean(snapshot.reading.data?.currentBook)}
            habitsDone={snapshot.habits.data?.completedToday ?? 0}
            habitsTotal={snapshot.habits.data?.scheduledToday ?? 0}
            pendingUrgencies={snapshot.focus?.data?.pendingUrgencies ?? 0}
          />

          <ReviewSummaryCard
            token={token}
            todayKey={todayKey}
            currentMonth={currentMonth}
            recentHabitLogs={snapshot.habits.data?.recentLogs ?? []}
            habitsScheduledToday={snapshot.habits.data?.scheduledToday ?? 0}
            financeSummary={financeVaultLocked ? null : snapshot.finances.data}
            financeVaultLocked={financeVaultLocked}
            waterMl={snapshot.wellness?.data?.waterMl ?? 0}
            waterGoalMl={snapshot.wellness?.data?.waterGoalMl ?? 2000}
            focusMinutesToday={snapshot.focus?.data?.focusMinutesToday ?? 0}
            onRefreshDashboard={() => setRefreshTick((t) => t + 1)}
            onNavigate={onNavigate}
            onUnauthorized={onUnauthorized}
          />

          <RemindersCard token={token} onUnauthorized={onUnauthorized} />

          {/* Frase do Dia compacta */}
          {snapshot.personal.data && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.personal.iconPill}`}
                >
                  <PersonalIcon className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    "{snapshot.personal.data.text}"
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    — {snapshot.personal.data.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('personal')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Pessoal</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
