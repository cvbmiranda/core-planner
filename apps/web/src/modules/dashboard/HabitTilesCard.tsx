import { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import type { Habit, HabitLog } from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import {
  addLocalDays,
  getDayOfWeekFromKey,
  isScheduledOnDay,
} from '../../shared/utils/date';

interface HabitTilesCardProps {
  todayKey: string;
  habitsToday: Habit[];
  recentLogs: HabitLog[];
  completedHabitIds: Set<string>;
  pausedHabitIds: Set<string>;
  togglingHabitIds: Set<string>;
  onToggleHabit: (habitId: string) => void;
  onTogglePauseHabit: (habitId: string) => void;
  onNavigate: (section: NavSection) => void;
}

function computeHabitStreak(
  habit: Habit,
  todayKey: string,
  completedDates: Set<string>,
  isPausedToday: boolean
): number {
  let streak = 0;

  for (let offset = 0; offset < 14; offset += 1) {
    const dateKey = addLocalDays(todayKey, -offset);
    const dow = getDayOfWeekFromKey(dateKey);
    if (!isScheduledOnDay(habit.days_mask, dow)) {
      continue;
    }

    if (completedDates.has(dateKey)) {
      streak += 1;
      continue;
    }

    // Today not completed yet (or paused today) does not break an active streak from yesterday
    if (offset === 0) {
      if (isPausedToday) continue;
      continue;
    }

    break;
  }

  return streak;
}

export function HabitTilesCard({
  todayKey,
  habitsToday,
  recentLogs,
  completedHabitIds,
  pausedHabitIds,
  togglingHabitIds,
  onToggleHabit,
  onTogglePauseHabit,
  onNavigate,
}: HabitTilesCardProps) {
  const logsByHabit = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const log of recentLogs) {
      let set = map.get(log.habit_id);
      if (!set) {
        set = new Set<string>();
        map.set(log.habit_id, set);
      }
      set.add(log.log_date);
    }
    return map;
  }, [recentLogs]);

  const last7Keys = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addLocalDays(todayKey, idx - 6)),
    [todayKey]
  );

  if (habitsToday.length === 0) {
    return null;
  }

  const doneCount = habitsToday.filter((h) => completedHabitIds.has(h.id)).length;
  const pausedCount = habitsToday.filter(
    (h) => pausedHabitIds.has(h.id) && !completedHabitIds.has(h.id)
  ).length;

  return (
    <section
      aria-label="Azulejos de hábitos de hoje"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Sparkles
              className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Azulejos de hábitos
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {doneCount} de {Math.max(0, habitsToday.length - pausedCount)} ativos feitos
            hoje
            {pausedCount > 0 ? ` • ${pausedCount} em pausa sem quebrar o histórico` : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('habits')}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
        >
          Ver todos
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {habitsToday.map((habit) => {
          const isDone = completedHabitIds.has(habit.id);
          const isPaused = pausedHabitIds.has(habit.id) && !isDone;
          const isBusy = togglingHabitIds.has(habit.id);

          const completedDates = new Set(logsByHabit.get(habit.id) ?? []);
          if (isDone) completedDates.add(todayKey);
          else completedDates.delete(todayKey);

          const streak = computeHabitStreak(habit, todayKey, completedDates, isPaused);

          return (
            <div
              key={habit.id}
              className={`flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border p-3 transition-colors ${
                isDone
                  ? 'border-emerald-300/90 bg-emerald-50/70 dark:border-emerald-800/80 dark:bg-emerald-950/35'
                  : isPaused
                    ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/60 dark:bg-amber-950/20'
                    : 'border-slate-200/90 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className={`truncate text-sm font-semibold ${
                      isDone
                        ? 'text-emerald-950 dark:text-emerald-100'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {habit.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <Flame
                        className={`h-3 w-3 ${
                          streak > 0
                            ? 'text-amber-500 dark:text-amber-400'
                            : 'text-slate-400'
                        }`}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      {streak} {streak === 1 ? 'dia' : 'dias'}
                    </span>
                    {isPaused && (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        Em pausa hoje
                      </span>
                    )}
                  </div>
                </div>

                {/* 7-day mini rhythm strip */}
                <div
                  className="flex shrink-0 items-center gap-1 pt-1"
                  aria-label="Últimos 7 dias"
                >
                  {last7Keys.map((dk) => {
                    const hit = completedDates.has(dk);
                    const isTodayCell = dk === todayKey;
                    return (
                      <span
                        key={dk}
                        title={dk}
                        className={`h-2 w-2 rounded-full ${
                          hit
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : isTodayCell && isPaused
                              ? 'bg-amber-400 dark:bg-amber-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onToggleHabit(habit.id)}
                  aria-pressed={isDone}
                  className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isDone
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400'
                      : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                  {isBusy ? 'Salvando...' : isDone ? 'Concluído' : 'Marcar hoje'}
                </button>

                {!isDone && (
                  <button
                    type="button"
                    onClick={() => onTogglePauseHabit(habit.id)}
                    aria-pressed={isPaused}
                    aria-label={
                      isPaused
                        ? `Retomar hábito ${habit.title} hoje`
                        : `Pausar hábito ${habit.title} hoje sem quebrar sequência`
                    }
                    title={
                      isPaused ? 'Retomar hoje' : 'Pausar hoje sem quebrar sequência'
                    }
                    className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      isPaused
                        ? 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isPaused ? (
                      <PlayCircle className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
