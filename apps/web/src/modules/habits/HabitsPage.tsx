import { useCallback, useEffect, useState } from 'react';
import type {
  CreateHabitRequest,
  Habit,
  HabitColor,
  HabitLog,
  UpdateHabitRequest,
} from '@core-planner/shared-types';
import { WeeklyGrid } from '../../shared/components/WeeklyGrid';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import {
  addLocalDays,
  getDayOfWeekFromKey,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { ConsistencyHeatmap } from './ConsistencyHeatmap';
import { HabitChecklist } from './HabitChecklist';
import { HabitFormModal } from './HabitFormModal';
import {
  ApiError,
  createHabitApi,
  deleteHabitApi,
  fetchHabitLogs,
  fetchHabits,
  toggleHabitLogApi,
  updateHabitApi,
} from './habits.api';

const GRID_COLOR_MAP: Record<HabitColor, string> = {
  indigo: 'bg-indigo-500 dark:bg-indigo-400',
  emerald: 'bg-emerald-500 dark:bg-emerald-400',
  amber: 'bg-amber-500 dark:bg-amber-400',
  rose: 'bg-rose-500 dark:bg-rose-400',
  sky: 'bg-sky-500 dark:bg-sky-400',
  violet: 'bg-violet-500 dark:bg-violet-400',
};

const HEATMAP_WEEKS = 12;

interface HabitsPageProps {
  token: string;
  onUnauthorized: () => void;
}

export function HabitsPage({ token, onUnauthorized }: HabitsPageProps) {
  const [todayKey] = useState<string>(getLocalTodayKey);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const initialCache = getCached<{ habits: Habit[]; logs: HabitLog[] }>(
    `habits:${todayKey}`
  );
  const [habits, setHabits] = useState<Habit[]>(() => initialCache?.habits ?? []);
  const [logs, setLogs] = useState<HabitLog[]>(() => initialCache?.logs ?? []);
  const [loading, setLoading] = useState<boolean>(() => initialCache === null);
  const [error, setError] = useState<string | null>(null);
  const [pendingHabitIds, setPendingHabitIds] = useState<Set<string>>(new Set());
  const [modalState, setModalState] = useState<{ open: boolean; habit: Habit | null }>({
    open: false,
    habit: null,
  });

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `habits:${selectedDate}`;
    const heatmapStart = addLocalDays(todayKey, -(HEATMAP_WEEKS * 7 - 1));
    const from = selectedDate < heatmapStart ? selectedDate : heatmapStart;
    const to = selectedDate > todayKey ? selectedDate : todayKey;

    Promise.all([fetchHabits(token, false), fetchHabitLogs(token, from, to)])
      .then(([fetchedHabits, fetchedLogs]) => {
        if (cancelled) return;
        setError(null);
        setHabits(fetchedHabits);
        setLogs(fetchedLogs);
        setCached(cacheKey, { habits: fetchedHabits, logs: fetchedLogs });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar os hábitos.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, selectedDate, handleApiError]);

  const handleToggleHabit = async (habitId: string) => {
    setPendingHabitIds((prev) => new Set(prev).add(habitId));
    setError(null);
    try {
      const updatedLog = await toggleHabitLogApi(token, habitId, selectedDate);
      setLogs((prev) => {
        const index = prev.findIndex(
          (log) => log.habit_id === habitId && log.log_date === selectedDate
        );
        if (index === -1) {
          return [...prev, updatedLog];
        }
        const next = [...prev];
        next[index] = updatedLog;
        return next;
      });
      invalidateCachePrefix('habits:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar registro do hábito.');
    } finally {
      setPendingHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });
    }
  };

  const handleSaveHabit = async (payload: CreateHabitRequest | UpdateHabitRequest) => {
    if (modalState.habit) {
      const updated = await updateHabitApi(token, modalState.habit.id, payload);
      setHabits((prev) =>
        updated.active
          ? prev.map((item) => (item.id === updated.id ? updated : item))
          : prev.filter((item) => item.id !== updated.id)
      );
    } else {
      const created = await createHabitApi(token, payload as CreateHabitRequest);
      setHabits((prev) => [...prev, created]);
    }
    invalidateCachePrefix('habits:');
    invalidateCachePrefix('dashboard:');
  };

  const handleDeleteHabit = async (habit: Habit) => {
    setError(null);
    try {
      await deleteHabitApi(token, habit.id);
      setHabits((prev) => prev.filter((item) => item.id !== habit.id));
      setLogs((prev) => prev.filter((log) => log.habit_id !== habit.id));
      invalidateCachePrefix('habits:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir hábito.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Hábitos e Rotina</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Acompanhe seu checklist diário, consistência e grade semanal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalState({ open: true, habit: null })}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          + Novo hábito
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando hábitos...
        </div>
      ) : (
        <>
          <HabitChecklist
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            habits={habits}
            logs={logs}
            pendingHabitIds={pendingHabitIds}
            onToggleHabit={handleToggleHabit}
            onEditHabit={(habit) => setModalState({ open: true, habit })}
            onDeleteHabit={handleDeleteHabit}
          />

          <ConsistencyHeatmap
            endDate={todayKey}
            weeks={HEATMAP_WEEKS}
            habits={habits}
            logs={logs}
            onSelectDate={setSelectedDate}
          />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3">
              <h2 className="text-base font-semibold tracking-tight">Grade Semanal</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Distribuição dos hábitos ativos pelos dias da semana.
              </p>
            </div>
            <WeeklyGrid
              items={habits.map((habit) => ({
                id: habit.id,
                title: habit.title,
                daysMask: habit.days_mask,
                colorClass: GRID_COLOR_MAP[habit.color],
              }))}
              highlightedDayIndex={getDayOfWeekFromKey(selectedDate)}
              emptyMessage="Crie seu primeiro hábito para visualizar a rotina semanal."
            />
          </section>
        </>
      )}

      {modalState.open && (
        <HabitFormModal
          habit={modalState.habit}
          onClose={() => setModalState({ open: false, habit: null })}
          onSubmit={handleSaveHabit}
        />
      )}
    </div>
  );
}
