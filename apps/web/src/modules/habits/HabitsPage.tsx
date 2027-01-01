import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Timer } from 'lucide-react';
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
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
  getDayOfWeekFromKey,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { FocusRoutinePanel } from '../focus/FocusRoutinePanel';
import { applyStarterTemplateApi } from '../templates/templates.api';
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
  const [activeSubTab, setActiveSubTab] = useState<'habits' | 'focus'>('habits');
  const [todayKey] = useState<string>(getLocalTodayKey);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [heatmapWeeks, setHeatmapWeeks] = useState<12 | 52>(HEATMAP_WEEKS);
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'daily' | 'custom'>('all');
  const initialCache = getCached<{ habits: Habit[]; logs: HabitLog[] }>(
    `habits:${todayKey}`
  );
  const [habits, setHabits] = useState<Habit[]>(() => initialCache?.habits ?? []);
  const [logs, setLogs] = useState<HabitLog[]>(() => initialCache?.logs ?? []);
  const [loading, setLoading] = useState<boolean>(() => initialCache === null);
  const [error, setError] = useState<string | null>(null);
  const [pendingHabitIds, setPendingHabitIds] = useState<Set<string>>(new Set());
  const [applyingTemplate, setApplyingTemplate] = useState(false);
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
    const cacheKey = `habits:${selectedDate}:${heatmapWeeks}`;
    const heatmapStart = addLocalDays(todayKey, -(heatmapWeeks * 7 - 1));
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
  }, [token, todayKey, selectedDate, heatmapWeeks, handleApiError]);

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

  const HabitsIcon = MODULE_THEMES.habits.icon;

  const handleApplyHabitsTemplate = async () => {
    if (applyingTemplate) return;
    setApplyingTemplate(true);
    setError(null);
    try {
      await applyStarterTemplateApi(token, 'habits-starter');
      const heatmapStart = addLocalDays(todayKey, -(HEATMAP_WEEKS * 7 - 1));
      const from = selectedDate < heatmapStart ? selectedDate : heatmapStart;
      const to = selectedDate > todayKey ? selectedDate : todayKey;
      const [fetchedHabits, fetchedLogs] = await Promise.all([
        fetchHabits(token, false),
        fetchHabitLogs(token, from, to),
      ]);
      setHabits(fetchedHabits);
      setLogs(fetchedLogs);
      setCached(`habits:${selectedDate}`, { habits: fetchedHabits, logs: fetchedLogs });
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao aplicar modelo de hábitos.');
    } finally {
      setApplyingTemplate(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.habits.iconPill}`}
          >
            <HabitsIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Hábitos e Rotina</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Acompanhe seus hábitos diários, consistência, foco e objetivos de estudo.
            </p>
          </div>
        </div>
        {activeSubTab === 'habits' && (
          <button
            type="button"
            onClick={() => setModalState({ open: true, habit: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Novo hábito</span>
          </button>
        )}
      </div>

      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Seções de Hábitos e Rotina"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'habits'}
          onClick={() => setActiveSubTab('habits')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
            activeSubTab === 'habits'
              ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          Hábitos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSubTab === 'focus'}
          onClick={() => setActiveSubTab('focus')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
            activeSubTab === 'focus'
              ? 'bg-emerald-600 text-white shadow-xs dark:bg-emerald-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Timer className="h-3.5 w-3.5" strokeWidth={1.75} />
          Foco &amp; Estudos
        </button>
      </div>

      {activeSubTab === 'focus' ? (
        <FocusRoutinePanel token={token} onUnauthorized={onUnauthorized} />
      ) : (
        <>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Filtrar hábitos por frequência"
                  className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
                >
                  {(
                    [
                      ['all', 'Todos'],
                      ['daily', 'Diários'],
                      ['custom', 'Dias específicos'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={scheduleFilter === id}
                      onClick={() => setScheduleFilter(id)}
                      className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                        scheduleFilter === id
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Período do mapa de consistência"
                  className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    aria-pressed={heatmapWeeks === 12}
                    onClick={() => setHeatmapWeeks(12)}
                    className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      heatmapWeeks === 12
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    12 semanas
                  </button>
                  <button
                    type="button"
                    aria-pressed={heatmapWeeks === 52}
                    onClick={() => setHeatmapWeeks(52)}
                    className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                      heatmapWeeks === 52
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    Ano (52 sem)
                  </button>
                </div>
              </div>

              <HabitChecklist
                selectedDate={selectedDate}
                onChangeDate={setSelectedDate}
                habits={habits.filter((h) =>
                  scheduleFilter === 'daily'
                    ? h.days_mask === 127
                    : scheduleFilter === 'custom'
                      ? h.days_mask !== 127
                      : true
                )}
                logs={logs}
                pendingHabitIds={pendingHabitIds}
                onToggleHabit={handleToggleHabit}
                onEditHabit={(habit) => setModalState({ open: true, habit })}
                onDeleteHabit={handleDeleteHabit}
                onCreateHabit={() => setModalState({ open: true, habit: null })}
                onApplyTemplate={() => void handleApplyHabitsTemplate()}
                applyingTemplate={applyingTemplate}
              />

              <ConsistencyHeatmap
                endDate={todayKey}
                weeks={heatmapWeeks}
                habits={habits}
                logs={logs}
                onSelectDate={setSelectedDate}
              />

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3">
                  <h2 className="text-base font-semibold tracking-tight">
                    Grade Semanal
                  </h2>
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
