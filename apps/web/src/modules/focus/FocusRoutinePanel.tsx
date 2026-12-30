import { useCallback, useEffect, useState } from 'react';
import type {
  CreateFocusSessionRequest,
  CreateStudyGoalRequest,
  DailyCheckin,
  FocusSession,
  StudyGoal,
  UpdateStudyGoalRequest,
  UpsertDailyCheckinRequest,
} from '@core-planner/shared-types';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { getActiveTimeZone, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { DailyCheckinCard } from './DailyCheckinCard';
import {
  createFocusSessionApi,
  createStudyGoalApi,
  deleteStudyGoalApi,
  fetchDailyCheckin,
  fetchFocusSessions,
  fetchStudyGoals,
  updateStudyGoalApi,
  upsertDailyCheckinApi,
} from './focus.api';
import { FocusTimerCard } from './FocusTimerCard';
import { StudyGoalsCard } from './StudyGoalsCard';

interface FocusRoutinePanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function FocusRoutinePanel({ token, onUnauthorized }: FocusRoutinePanelProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();

  const sessionsKey = `focus:sessions:${todayKey}:${tz}`;
  const goalsKey = 'focus:study-goals';
  const checkinKey = `focus:checkin:${todayKey}:${tz}`;

  const cachedSessions = getCached<FocusSession[]>(sessionsKey);
  const cachedGoals = getCached<StudyGoal[]>(goalsKey);
  const cachedCheckin = getCached<DailyCheckin | null>(checkinKey);

  const [sessions, setSessions] = useState<FocusSession[]>(() => cachedSessions ?? []);
  const [goals, setGoals] = useState<StudyGoal[]>(() => cachedGoals ?? []);
  const [selectedGoalId, setSelectedGoalId] = useState<string>('');
  const [checkin, setCheckin] = useState<DailyCheckin | null>(
    () => cachedCheckin ?? null
  );
  const [loading, setLoading] = useState<boolean>(
    () => cachedSessions === null || cachedGoals === null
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
      fetchStudyGoals(token),
      fetchDailyCheckin(token, todayKey),
    ])
      .then(([loadedSessions, loadedGoals, loadedCheckin]) => {
        if (cancelled) return;
        setError(null);
        setCached(sessionsKey, loadedSessions);
        setCached(goalsKey, loadedGoals);
        setCached(checkinKey, loadedCheckin);
        setSessions(loadedSessions);
        setGoals(loadedGoals);
        setCheckin(loadedCheckin);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar dados de foco e estudos.');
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
  }, [token, todayKey, sessionsKey, goalsKey, checkinKey, handleApiError]);

  const handleCompleteSession = async (
    payload: CreateFocusSessionRequest,
    linkedGoalId?: string
  ) => {
    const created = await createFocusSessionApi(token, payload);
    setSessions((prev) => [created, ...prev]);

    if (linkedGoalId) {
      const updatedGoal = await updateStudyGoalApi(token, linkedGoalId, {
        add_minutes: payload.duration_minutes,
      });
      setGoals((prev) => prev.map((g) => (g.id === updatedGoal.id ? updatedGoal : g)));
    }

    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleCreateGoal = async (payload: CreateStudyGoalRequest) => {
    const created = await createStudyGoalApi(token, payload);
    setGoals((prev) => [created, ...prev]);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleUpdateGoal = async (goalId: string, payload: UpdateStudyGoalRequest) => {
    const updated = await updateStudyGoalApi(token, goalId, payload);
    setGoals((prev) => prev.map((g) => (g.id === goalId ? updated : g)));
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleDeleteGoal = async (goalId: string) => {
    await deleteStudyGoalApi(token, goalId);
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
    if (selectedGoalId === goalId) {
      setSelectedGoalId('');
    }
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleSaveCheckin = async (payload: UpsertDailyCheckinRequest) => {
    const saved = await upsertDailyCheckinApi(token, todayKey, payload);
    setCheckin(saved);
    invalidateCachePrefix('focus:');
    invalidateCachePrefix('dashboard:');
  };

  const handleFocusGoal = (goalId: string) => {
    setSelectedGoalId(goalId);
    const el = document.getElementById('focus-timer-section');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Carregando foco e estudos...
      </div>
    );
  }

  const activeGoals = goals.filter((g) => g.status === 'active');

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
        activeGoals={activeGoals}
        selectedGoalId={selectedGoalId}
        onSelectGoalId={setSelectedGoalId}
        onCompleteSession={handleCompleteSession}
      />

      <StudyGoalsCard
        goals={goals}
        selectedGoalId={selectedGoalId}
        onFocusGoal={handleFocusGoal}
        onCreate={handleCreateGoal}
        onUpdate={handleUpdateGoal}
        onDelete={handleDeleteGoal}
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
