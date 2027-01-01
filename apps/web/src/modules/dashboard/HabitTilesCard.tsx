import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  Flower2,
  Pause,
  PauseCircle,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Timer,
} from 'lucide-react';
import type { Habit, HabitLog } from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { useInViewActive } from '../../shared/hooks/useInViewActive';
import {
  addLocalDays,
  getDayOfWeekFromKey,
  isScheduledOnDay,
} from '../../shared/utils/date';

const FREEZE_PREF_KEY = 'core-planner:habit-freeze-enabled';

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

function readFreezeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(FREEZE_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function detectHabitDurationMinutes(title: string): number | null {
  const minMatch = /\b(\d{1,3})\s*(?:min(?:utos?)?|m)\b/i.exec(title);
  if (minMatch) {
    const val = Number(minMatch[1]);
    if (val >= 1 && val <= 180) return val;
  }
  const hourMatch = /\b(\d{1,2})\s*(?:h(?:oras?)?)\b/i.exec(title);
  if (hourMatch) {
    const val = Number(hourMatch[1]) * 60;
    if (val >= 15 && val <= 180) return val;
  }
  return null;
}

function computeHabitStreak(
  habit: Habit,
  todayKey: string,
  completedDates: Set<string>,
  isPausedToday: boolean,
  freezeEnabled: boolean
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

    if (offset === 0) {
      if (isPausedToday && freezeEnabled) continue;
      continue;
    }

    break;
  }

  return streak;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const FLOWER_COLORS = ['#10b981', '#f59e0b', '#ec4899', '#6366f1', '#0ea5e9'];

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
  const { ref, active } = useInViewActive<HTMLElement>();
  const [freezeEnabled, setFreezeEnabled] = useState<boolean>(readFreezeEnabled);
  const [timerHabitId, setTimerHabitId] = useState<string | null>(null);
  const [timerTotalSec, setTimerTotalSec] = useState<number>(15 * 60);
  const [timerStartedAt, setTimerStartedAt] = useState<number | null>(null);
  const [timerAccumulatedMs, setTimerAccumulatedMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (timerStartedAt === null) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timerStartedAt]);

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

  const gardenDaysCount = useMemo(() => {
    const dates = new Set<string>(recentLogs.map((l) => l.log_date));
    if (completedHabitIds.size > 0) dates.add(todayKey);
    return Math.min(14, dates.size);
  }, [recentLogs, completedHabitIds, todayKey]);

  const toggleFreezeSetting = () => {
    setFreezeEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FREEZE_PREF_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const openHabitTimer = (habit: Habit) => {
    const detected = detectHabitDurationMinutes(habit.title) ?? 15;
    if (timerHabitId === habit.id) {
      setTimerHabitId(null);
      setTimerStartedAt(null);
      setTimerAccumulatedMs(0);
      return;
    }
    setTimerHabitId(habit.id);
    setTimerTotalSec(detected * 60);
    setTimerStartedAt(null);
    setTimerAccumulatedMs(0);
  };

  const toggleTimerRunning = () => {
    const now = Date.now();
    if (timerStartedAt !== null) {
      setTimerAccumulatedMs((prev) => prev + Math.max(0, now - timerStartedAt));
      setTimerStartedAt(null);
    } else {
      setTimerStartedAt(now);
      setNowMs(now);
    }
  };

  const resetTimer = () => {
    setTimerStartedAt(null);
    setTimerAccumulatedMs(0);
  };

  if (habitsToday.length === 0) {
    return null;
  }

  const doneCount = habitsToday.filter((h) => completedHabitIds.has(h.id)).length;
  const pausedCount = habitsToday.filter(
    (h) => pausedHabitIds.has(h.id) && !completedHabitIds.has(h.id)
  ).length;

  const timerElapsedSec = Math.floor(
    (timerAccumulatedMs +
      (timerStartedAt !== null ? Math.max(0, nowMs - timerStartedAt) : 0)) /
      1000
  );
  const timerRemainingSec = Math.max(0, timerTotalSec - timerElapsedSec);

  return (
    <section
      ref={ref}
      aria-label="Azulejos de hábitos de hoje"
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900 ${
        active ? '' : 'cp-scene-paused'
      }`}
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
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {doneCount} de {Math.max(0, habitsToday.length - pausedCount)} ativos feitos
            hoje
            {pausedCount > 0
              ? ` • ${pausedCount} em descanso (${freezeEnabled ? 'sequência preservada' : 'sem proteção'})`
              : ''}
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={freezeEnabled}
            onClick={toggleFreezeSetting}
            title="Ativar ou desligar proteção de pausa sem culpa na sequência"
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              freezeEnabled
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400'
            }`}
          >
            {freezeEnabled ? (
              <ShieldCheck
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <ShieldOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{freezeEnabled ? 'Pausa gentil ativa' : 'Pausa gentil off'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('habits')}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
          >
            Ver todos
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mini-garden de flores por dias concluídos (14 dias) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2 dark:border-emerald-900/50 dark:bg-emerald-950/20">
        <div className="flex items-center gap-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          <Flower2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <span>
            Jardim de constância:{' '}
            <strong className="tabular-nums">{gardenDaysCount}</strong>{' '}
            {gardenDaysCount === 1 ? 'flor' : 'flores'} nos últimos 14 dias
          </span>
        </div>
        <div className="flex items-end gap-1" aria-hidden="true">
          {Array.from({ length: Math.max(1, gardenDaysCount) }).map((_, idx) => {
            const hasFlower = idx < gardenDaysCount;
            const color = FLOWER_COLORS[idx % FLOWER_COLORS.length];
            return (
              <svg
                key={`flower-${idx}`}
                viewBox="0 0 16 20"
                className={`h-5 w-4 ${hasFlower ? 'cp-gentle-float' : 'opacity-30'}`}
              >
                <line
                  x1="8"
                  y1="19"
                  x2="8"
                  y2="9"
                  stroke="#059669"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                {hasFlower ? (
                  <>
                    <circle cx="8" cy="5" r="2.2" fill={color} />
                    <circle cx="5.2" cy="7.2" r="2" fill={color} />
                    <circle cx="10.8" cy="7.2" r="2" fill={color} />
                    <circle cx="8" cy="7.5" r="1.4" fill="#fef08a" />
                  </>
                ) : (
                  <circle cx="8" cy="9" r="1.6" fill="#94a3b8" />
                )}
              </svg>
            );
          })}
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {habitsToday.map((habit) => {
          const isDone = completedHabitIds.has(habit.id);
          const isPaused = pausedHabitIds.has(habit.id) && !isDone;
          const isBusy = togglingHabitIds.has(habit.id);
          const detectedMin = detectHabitDurationMinutes(habit.title);
          const isTimerOpen = timerHabitId === habit.id;

          const completedDates = new Set(logsByHabit.get(habit.id) ?? []);
          if (isDone) completedDates.add(todayKey);
          else completedDates.delete(todayKey);

          const streak = computeHabitStreak(
            habit,
            todayKey,
            completedDates,
            isPaused,
            freezeEnabled
          );

          return (
            <div
              key={habit.id}
              className={`flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors ${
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
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-900 dark:text-slate-200">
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
                    {detectedMin && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium tabular-nums text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <Timer
                          className="h-3 w-3"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {detectedMin} min
                      </span>
                    )}
                    {isPaused && (
                      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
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

              {isPaused && freezeEnabled && (
                <p className="text-xs text-amber-800 dark:text-amber-300">
                  Dia de descanso — sua sequência segue preservada.
                </p>
              )}

              {isTimerOpen && !isDone && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200/80 bg-white px-2.5 py-1.5 dark:border-indigo-900/60 dark:bg-slate-900">
                  <span className="font-mono text-sm font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                    {formatTimer(timerRemainingSec)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={toggleTimerRunning}
                      aria-label={
                        timerStartedAt !== null ? 'Pausar timer' : 'Iniciar timer'
                      }
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500"
                    >
                      {timerStartedAt !== null ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={resetTimer}
                      aria-label="Reiniciar timer"
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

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
                  <>
                    <button
                      type="button"
                      onClick={() => openHabitTimer(habit)}
                      aria-pressed={isTimerOpen}
                      aria-label={`Timer de duração para ${habit.title}`}
                      title="Timer do hábito"
                      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        isTimerOpen
                          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Timer className="h-4 w-4" strokeWidth={1.75} />
                    </button>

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
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
