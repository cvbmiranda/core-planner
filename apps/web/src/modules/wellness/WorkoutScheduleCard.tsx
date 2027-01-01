import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Dumbbell,
  Link2,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import type { Habit, WorkoutSchedule } from '@core-planner/shared-types';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import {
  getDayOfWeekFromKey,
  getLocalTodayKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import {
  ApiError,
  fetchHabitLogs,
  fetchHabits,
  toggleHabitLogApi,
} from '../habits/habits.api';
import { fetchWorkoutSchedule, upsertWorkoutScheduleApi } from './wellness.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

const WEEKDAYS = [
  { index: 0, short: 'Dom', full: 'Domingo' },
  { index: 1, short: 'Seg', full: 'Segunda' },
  { index: 2, short: 'Ter', full: 'Terça' },
  { index: 3, short: 'Qua', full: 'Quarta' },
  { index: 4, short: 'Qui', full: 'Quinta' },
  { index: 5, short: 'Sex', full: 'Sexta' },
  { index: 6, short: 'Sáb', full: 'Sábado' },
] as const;

interface WorkoutScheduleCardProps {
  token: string;
  availableSplits: string[];
  onSelectSplit: (split: string) => void;
  onUnauthorized: () => void;
}

export function WorkoutScheduleCard({
  token,
  availableSplits,
  onSelectSplit,
  onUnauthorized,
}: WorkoutScheduleCardProps) {
  const todayKey = getLocalTodayKey();
  const todayIndex = getDayOfWeekFromKey(todayKey);
  const scheduleCacheKey = 'wellness:workout-schedule';

  const [schedule, setSchedule] = useState<WorkoutSchedule | null>(() =>
    getCached<WorkoutSchedule>(scheduleCacheKey)
  );
  const [habits, setHabits] = useState<Habit[]>([]);
  const [linkedHabitDoneToday, setLinkedHabitDoneToday] = useState(false);
  const [togglingHabit, setTogglingHabit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [daysMask, setDaysMask] = useState(0);
  const [scheduledTime, setScheduledTime] = useState('18:00');
  const [daySplits, setDaySplits] = useState<Record<string, string>>({});
  const [syncHabit, setSyncHabit] = useState(true);
  const [linkedHabitId, setLinkedHabitId] = useState<string>('');
  const [habitTitle, setHabitTitle] = useState('Ir para a academia');
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const refreshLinkedHabits = async (currentSchedule: WorkoutSchedule) => {
    const [loadedHabits, todayLogs] = await Promise.all([
      fetchHabits(token, false),
      fetchHabitLogs(token, todayKey, todayKey),
    ]);
    setHabits(loadedHabits);
    if (currentSchedule.linked_habit_id) {
      const done = todayLogs.some(
        (l) => l.habit_id === currentSchedule.linked_habit_id && l.completed
      );
      setLinkedHabitDoneToday(done);
    } else {
      setLinkedHabitDoneToday(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchWorkoutSchedule(token),
      fetchHabits(token, false),
      fetchHabitLogs(token, todayKey, todayKey),
    ])
      .then(([loadedSchedule, loadedHabits, todayLogs]) => {
        if (cancelled) return;
        setSchedule(loadedSchedule);
        setCached(scheduleCacheKey, loadedSchedule);
        setHabits(loadedHabits);
        if (loadedSchedule.linked_habit_id) {
          const done = todayLogs.some(
            (l) => l.habit_id === loadedSchedule.linked_habit_id && l.completed
          );
          setLinkedHabitDoneToday(done);
        } else {
          setLinkedHabitDoneToday(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled && err instanceof ApiError && err.status === 401) {
          onUnauthorized();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, onUnauthorized]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving, closeModal]);

  const openModal = (trigger: HTMLButtonElement | null) => {
    lastTriggerRef.current = trigger;
    setError(null);
    const currentMask = schedule?.days_mask ?? 0;
    // Default suggestion: Seg, Ter, Qui, Sex if nothing configured yet
    const initialMask =
      currentMask > 0 ? currentMask : (1 << 1) | (1 << 2) | (1 << 4) | (1 << 5);
    setDaysMask(initialMask);
    setScheduledTime(schedule?.scheduled_time || '18:00');

    const nextSplits: Record<string, string> = { ...(schedule?.day_splits ?? {}) };
    if (Object.keys(nextSplits).length === 0 && availableSplits.length > 0) {
      let splitIdx = 0;
      for (const wd of WEEKDAYS) {
        if (
          isScheduledOnDay(initialMask, wd.index) &&
          splitIdx < availableSplits.length
        ) {
          nextSplits[String(wd.index)] = availableSplits[splitIdx];
          splitIdx += 1;
        }
      }
    }
    setDaySplits(nextSplits);
    setSyncHabit(schedule ? schedule.sync_habit || currentMask === 0 : true);
    setLinkedHabitId(schedule?.linked_habit_id ?? '');
    setHabitTitle('Ir para a academia');
    setModalOpen(true);
  };

  const toggleDayBit = (dayIndex: number) => {
    const bit = 1 << dayIndex;
    setDaysMask((prev) => {
      const next = prev ^ bit;
      if ((next & bit) !== 0 && availableSplits.length > 0) {
        setDaySplits((prevSplits) => {
          if (prevSplits[String(dayIndex)]) return prevSplits;
          const usedCount = Object.keys(prevSplits).length;
          return {
            ...prevSplits,
            [String(dayIndex)]: availableSplits[usedCount % availableSplits.length],
          };
        });
      }
      return next;
    });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError(null);
    try {
      const filteredSplits: Record<string, string> = {};
      for (const wd of WEEKDAYS) {
        if (isScheduledOnDay(daysMask, wd.index)) {
          const val = daySplits[String(wd.index)]?.trim();
          if (val) filteredSplits[String(wd.index)] = val;
        }
      }

      const saved = await upsertWorkoutScheduleApi(token, {
        enabled: daysMask > 0,
        days_mask: daysMask,
        scheduled_time: scheduledTime,
        day_splits: filteredSplits,
        sync_habit: syncHabit && daysMask > 0,
        linked_habit_id: syncHabit && linkedHabitId ? linkedHabitId : null,
        habit_title:
          syncHabit && !linkedHabitId
            ? habitTitle.trim() || 'Ir para a academia'
            : undefined,
      });

      setSchedule(saved);
      setCached(scheduleCacheKey, saved);
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('habits:');
      invalidateCachePrefix('dashboard:');
      await refreshLinkedHabits(saved);
      closeModal();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar agenda de treino.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTodayHabit = async () => {
    if (!schedule?.linked_habit_id || togglingHabit) return;
    setTogglingHabit(true);
    setError(null);
    try {
      const updated = await toggleHabitLogApi(token, schedule.linked_habit_id, todayKey);
      setLinkedHabitDoneToday(updated.completed);
      invalidateCachePrefix('habits:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar hábito.');
    } finally {
      setTogglingHabit(false);
    }
  };

  const isConfigured = Boolean(schedule && schedule.enabled && schedule.days_mask > 0);
  const isTodayGymDay = isConfigured && isScheduledOnDay(schedule!.days_mask, todayIndex);
  const todaySplit = isTodayGymDay ? schedule!.day_splits[String(todayIndex)] : undefined;
  const linkedHabit = schedule?.linked_habit_id
    ? (habits.find((h) => h.id === schedule.linked_habit_id) ?? null)
    : null;

  const selectedDayIndices = WEEKDAYS.filter((wd) =>
    isScheduledOnDay(daysMask, wd.index)
  );

  return (
    <>
      <div className="mt-4 rounded-xl border border-orange-200/80 bg-orange-50/50 p-3.5 dark:border-orange-900/50 dark:bg-orange-950/20">
        {!isConfigured ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-950/80 dark:text-orange-300">
                <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Agenda da Academia
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Defina seus dias e horário de treino para aparecer na Agenda e
                  sincronizar com seus Hábitos.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => openModal(e.currentTarget)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-orange-700"
            >
              <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
              Configurar dias e horário
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-800 dark:text-orange-200">
                  <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Agenda da Academia
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200">
                  <Clock className="h-3 w-3 text-orange-500" strokeWidth={1.75} />
                  {schedule!.scheduled_time}
                </span>
                {linkedHabit && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    <Link2 className="h-3 w-3" strokeWidth={1.75} />
                    Hábito: {linkedHabit.title}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isTodayGymDay && linkedHabit && (
                  <button
                    type="button"
                    disabled={togglingHabit}
                    onClick={() => void handleToggleTodayHabit()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                      linkedHabitDoneToday
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {linkedHabitDoneToday
                      ? 'Treino concluído hoje'
                      : 'Concluir treino de hoje'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => openModal(e.currentTarget)}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs font-medium text-orange-700 transition-colors hover:bg-orange-100/70 dark:border-orange-900/60 dark:bg-slate-900 dark:text-orange-300 dark:hover:bg-orange-950/50"
                >
                  <Pencil className="h-3 w-3" strokeWidth={1.75} />
                  Editar agenda
                </button>
              </div>
            </div>

            {/* 7-day strip */}
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((wd) => {
                const scheduled = isScheduledOnDay(schedule!.days_mask, wd.index);
                const splitLabel = schedule!.day_splits[String(wd.index)];
                const isToday = wd.index === todayIndex;

                return (
                  <button
                    key={wd.index}
                    type="button"
                    disabled={!scheduled || !splitLabel}
                    onClick={() => {
                      if (splitLabel) onSelectSplit(splitLabel);
                    }}
                    title={
                      scheduled
                        ? `${wd.full} às ${schedule!.scheduled_time}${splitLabel ? ` · ${splitLabel}` : ''}`
                        : `${wd.full} — descanso`
                    }
                    className={`flex flex-col items-center justify-center rounded-lg border px-1 py-1.5 text-center transition-colors ${
                      scheduled
                        ? isToday
                          ? 'border-orange-500 bg-orange-600 text-white shadow-xs'
                          : 'border-orange-200 bg-white text-orange-800 hover:bg-orange-100/60 dark:border-orange-900/60 dark:bg-slate-900 dark:text-orange-200 dark:hover:bg-orange-950/50'
                        : isToday
                          ? 'border-slate-300 bg-white/80 text-slate-500 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400'
                          : 'border-transparent bg-white/40 text-slate-400 dark:bg-slate-900/30 dark:text-slate-600'
                    }`}
                  >
                    <span className="text-[11px] font-semibold">{wd.short}</span>
                    {scheduled ? (
                      <span
                        className={`mt-0.5 max-w-full truncate text-[9px] font-medium ${
                          isToday
                            ? 'text-orange-100'
                            : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {splitLabel
                          ? splitLabel.split('—')[0].trim()
                          : schedule!.scheduled_time}
                      </span>
                    ) : (
                      <span className="mt-0.5 text-[9px] opacity-60">—</span>
                    )}
                  </button>
                );
              })}
            </div>

            {isTodayGymDay && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Dumbbell className="h-3.5 w-3.5 text-orange-500" strokeWidth={1.75} />
                  Hoje é dia de treino às{' '}
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {schedule!.scheduled_time}
                  </strong>
                  {todaySplit ? (
                    <>
                      {' '}
                      ·{' '}
                      <strong className="font-semibold text-orange-700 dark:text-orange-300">
                        {todaySplit}
                      </strong>
                    </>
                  ) : null}
                </span>
                {todaySplit && (
                  <button
                    type="button"
                    onClick={() => onSelectSplit(todaySplit)}
                    className="text-xs font-semibold text-orange-700 hover:underline dark:text-orange-300"
                  >
                    Abrir treino de hoje
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Configurar Agenda da Academia */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workout-schedule-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeModal();
          }}
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
                  <CalendarDays className="h-4.5 w-4.5" strokeWidth={1.75} />
                </span>
                <div>
                  <h4
                    id="workout-schedule-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Agenda da Academia
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Escolha os dias, o horário e se deseja sincronizar com seus Hábitos.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
              {/* Days of week */}
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Quais dias pretende ir à academia?
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAYS.map((wd) => {
                    const active = isScheduledOnDay(daysMask, wd.index);
                    return (
                      <button
                        key={wd.index}
                        type="button"
                        onClick={() => toggleDayBit(wd.index)}
                        className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-orange-600 bg-orange-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        {wd.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time */}
              <div>
                <label
                  htmlFor="workout-schedule-time"
                  className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Horário do treino
                </label>
                <AppTimePicker
                  id="workout-schedule-time"
                  required
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full max-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Split per selected day */}
              {availableSplits.length > 0 && selectedDayIndices.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Divisão por dia (opcional)
                  </p>
                  <div className="space-y-2">
                    {selectedDayIndices.map((wd) => (
                      <div
                        key={wd.index}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="w-20 text-xs font-medium text-slate-600 dark:text-slate-300">
                          {wd.full}
                        </span>
                        <AppSelect
                          aria-label={`Divisão de ${wd.full}`}
                          value={daySplits[String(wd.index)] ?? ''}
                          onChange={(e) =>
                            setDaySplits((prev) => ({
                              ...prev,
                              [String(wd.index)]: e.target.value,
                            }))
                          }
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          <option value="">Treino geral</option>
                          {availableSplits.map((split) => (
                            <option key={split} value={split}>
                              {split}
                            </option>
                          ))}
                        </AppSelect>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Link with Habits */}
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={syncHabit}
                    onChange={(e) => setSyncHabit(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Relacionar aos meus Hábitos
                    </span>
                    <p className="mt-0.5 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                      Sincroniza os dias de academia com um hábito para contar na sua
                      consistência e no checklist de Hoje.
                    </p>
                  </div>
                </label>

                {syncHabit && (
                  <div className="mt-3 space-y-2 border-t border-emerald-200/70 pt-3 dark:border-emerald-900/40">
                    <div>
                      <label
                        htmlFor="workout-linked-habit"
                        className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                      >
                        Qual hábito vincular?
                      </label>
                      <AppSelect
                        id="workout-linked-habit"
                        value={linkedHabitId}
                        onChange={(e) => setLinkedHabitId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="">
                          Criar hábito automaticamente nos dias selecionados
                        </option>
                        {habits.map((h) => (
                          <option key={h.id} value={h.id}>
                            Vincular a: {h.title}
                          </option>
                        ))}
                      </AppSelect>
                    </div>

                    {!linkedHabitId && (
                      <div>
                        <label
                          htmlFor="workout-habit-title"
                          className="mb-1 block text-[11px] font-medium text-slate-700 dark:text-slate-300"
                        >
                          Nome do novo hábito
                        </label>
                        <input
                          id="workout-habit-title"
                          type="text"
                          value={habitTitle}
                          onChange={(e) => setHabitTitle(e.target.value)}
                          placeholder="Ex.: Ir para a academia"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar agenda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
