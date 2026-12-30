import { useCallback, useEffect, useState } from 'react';
import type {
  CreateFocusSessionRequest,
  CreateUrgentTaskRequest,
  DailyCheckin,
  FocusSession,
  UpdateUrgentTaskRequest,
  UpsertDailyCheckinRequest,
  UrgentTask,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { getActiveTimeZone, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { fetchWorkoutSchedule } from '../wellness/wellness.api';
import { DailyCheckinCard } from './DailyCheckinCard';
import {
  createFocusSessionApi,
  createUrgentTaskApi,
  deleteUrgentTaskApi,
  fetchDailyCheckin,
  fetchFocusSessions,
  fetchUrgentTasks,
  updateUrgentTaskApi,
  upsertDailyCheckinApi,
} from './focus.api';
import { FocusTimerCard } from './FocusTimerCard';
import { UrgentTasksCard } from './UrgentTasksCard';

interface FocusRoutinePanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function FocusRoutinePanel({ token, onUnauthorized }: FocusRoutinePanelProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();

  const sessionsKey = `focus:sessions:${todayKey}:${tz}`;
  const urgenciesKey = 'focus:urgencies';
  const checkinKey = `focus:checkin:${todayKey}:${tz}`;

  const cachedSessions = getCached<FocusSession[]>(sessionsKey);
  const cachedUrgencies = getCached<UrgentTask[]>(urgenciesKey);
  const cachedCheckin = getCached<DailyCheckin | null>(checkinKey);

  const [sessions, setSessions] = useState<FocusSession[]>(() => cachedSessions ?? []);
  const [urgencies, setUrgencies] = useState<UrgentTask[]>(() => cachedUrgencies ?? []);
  const [checkin, setCheckin] = useState<DailyCheckin | null>(
    () => cachedCheckin ?? null
  );
  const [workoutSchedule, setWorkoutSchedule] = useState<WorkoutSchedule | null>(() =>
    getCached<WorkoutSchedule>('wellness:workout-schedule')
  );
  const [loading, setLoading] = useState<boolean>(
    () => cachedSessions === null || cachedUrgencies === null
  );
  const [error, setError] = useState<string | null>(null);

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

    Promise.all([
      fetchFocusSessions(token, todayKey),
      fetchUrgentTasks(token),
      fetchDailyCheckin(token, todayKey),
      fetchWorkoutSchedule(token).catch(() => null),
    ])
      .then(([loadedSessions, loadedUrgencies, loadedCheckin, loadedSchedule]) => {
        if (cancelled) return;
        setError(null);
        setCached(sessionsKey, loadedSessions);
        setCached(urgenciesKey, loadedUrgencies);
        setCached(checkinKey, loadedCheckin);
        if (loadedSchedule) {
          setCached('wellness:workout-schedule', loadedSchedule);
          setWorkoutSchedule(loadedSchedule);
        }
        setSessions(loadedSessions);
        setUrgencies(loadedUrgencies);
        setCheckin(loadedCheckin);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar dados de foco e rotina.');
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
  }, [token, todayKey, sessionsKey, urgenciesKey, checkinKey, handleApiError]);

  const handleCompleteSession = async (payload: CreateFocusSessionRequest) => {
    const created = await createFocusSessionApi(token, payload);
    setSessions((prev) => [created, ...prev]);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleCreateUrgency = async (payload: CreateUrgentTaskRequest) => {
    const created = await createUrgentTaskApi(token, payload);
    setUrgencies((prev) => [created, ...prev]);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleUpdateUrgency = async (
    taskId: string,
    payload: UpdateUrgentTaskRequest
  ) => {
    const updated = await updateUrgentTaskApi(token, taskId, payload);
    setUrgencies((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleDeleteUrgency = async (taskId: string) => {
    await deleteUrgentTaskApi(token, taskId);
    setUrgencies((prev) => prev.filter((t) => t.id !== taskId));
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleSaveCheckin = async (payload: UpsertDailyCheckinRequest) => {
    const saved = await upsertDailyCheckinApi(token, todayKey, payload);
    setCheckin(saved);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Carregando foco e rotina...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <FocusTimerCard
        sessionsToday={sessions}
        onCompleteSession={handleCompleteSession}
      />

      <UrgentTasksCard
        urgencies={urgencies}
        workoutSchedule={workoutSchedule}
        onCreate={handleCreateUrgency}
        onUpdate={handleUpdateUrgency}
        onDelete={handleDeleteUrgency}
      />

      <DailyCheckinCard
        key={`${todayKey}:${checkin?.updated_at ?? 'none'}`}
        todayKey={todayKey}
        initialCheckin={checkin}
        onSave={handleSaveCheckin}
      />
    </div>
  );
}
