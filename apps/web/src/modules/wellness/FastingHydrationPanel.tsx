import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Clock, Droplets, Minus, Play, Plus, Square } from 'lucide-react';
import type { DailyHealthLog, FastingSession } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getActiveTimeZone, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { SleepTrackerCard } from './SleepTrackerCard';
import {
  endFastingApi,
  fetchFastingSessions,
  fetchWaterLog,
  startFastingApi,
  upsertWaterLogApi,
} from './wellness.api';

const FASTING_PRESETS = [14, 16, 18, 24] as const;

function formatElapsedMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface FastingHydrationPanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function FastingHydrationPanel({
  token,
  onUnauthorized,
}: FastingHydrationPanelProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();
  const fastingKey = 'wellness:fasting';
  const waterKey = `wellness:water:${todayKey}:${tz}`;

  const cachedFasting = getCached<FastingSession[]>(fastingKey);
  const cachedWater = getCached<DailyHealthLog | null>(waterKey);

  const [sessions, setSessions] = useState<FastingSession[]>(() => cachedFasting ?? []);
  const [waterLog, setWaterLog] = useState<DailyHealthLog | null>(
    () => cachedWater ?? null
  );
  const [targetHours, setTargetHours] = useState<number>(16);
  const [goalInput, setGoalInput] = useState<string>(() =>
    String(cachedWater?.water_goal_ml ?? 2000)
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState<boolean>(() => cachedFasting === null);
  const [fastingBusy, setFastingBusy] = useState(false);
  const [waterBusy, setWaterBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSession = sessions.find((s) => s.ended_at === null) ?? null;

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

    Promise.all([fetchFastingSessions(token), fetchWaterLog(token, todayKey)])
      .then(([loadedSessions, loadedWater]) => {
        if (cancelled) return;
        setError(null);
        setCached(fastingKey, loadedSessions);
        setCached(waterKey, loadedWater);
        setSessions(loadedSessions);
        setWaterLog(loadedWater);
        if (loadedWater) {
          setGoalInput(String(loadedWater.water_goal_ml));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar jejum e hidratação.');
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
  }, [token, todayKey, fastingKey, waterKey, handleApiError]);

  // Date.now() clock synced on visibilitychange when a fast is active
  useEffect(() => {
    if (!activeSession) return;

    const tick = () => setNowMs(Date.now());
    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeSession]);

  const handleStartFasting = async () => {
    if (fastingBusy || activeSession) return;
    setFastingBusy(true);
    setError(null);
    try {
      const created = await startFastingApi(token, { target_hours: targetHours });
      setSessions((prev) => [created, ...prev]);
      setNowMs(Date.now());
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao iniciar jejum.');
    } finally {
      setFastingBusy(false);
    }
  };

  const handleEndFasting = async () => {
    if (fastingBusy || !activeSession) return;
    setFastingBusy(true);
    setError(null);
    try {
      const ended = await endFastingApi(token, activeSession.id);
      setSessions((prev) => prev.map((s) => (s.id === ended.id ? ended : s)));
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao encerrar jejum.');
    } finally {
      setFastingBusy(false);
    }
  };

  const updateWater = async (nextWaterMl: number, nextGoalMl?: number) => {
    if (waterBusy) return;
    const clampedWater = Math.max(0, Math.min(20000, nextWaterMl));
    setWaterBusy(true);
    setError(null);
    try {
      const saved = await upsertWaterLogApi(token, todayKey, {
        water_ml: clampedWater,
        water_goal_ml: nextGoalMl,
      });
      setWaterLog(saved);
      setGoalInput(String(saved.water_goal_ml));
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar hidratação.');
    } finally {
      setWaterBusy(false);
    }
  };

  const handleSaveGoal = (event: FormEvent) => {
    event.preventDefault();
    const parsedGoal = Number(goalInput);
    if (!Number.isInteger(parsedGoal) || parsedGoal < 250 || parsedGoal > 20000) {
      setError('Informe uma meta diária entre 250 ml e 20000 ml.');
      return;
    }
    void updateWater(waterLog?.water_ml ?? 0, parsedGoal);
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Carregando jejum e hidratação...
      </div>
    );
  }

  const currentWaterMl = waterLog?.water_ml ?? 0;
  const currentGoalMl = waterLog?.water_goal_ml ?? 2000;
  const activeElapsedMs = activeSession
    ? Math.max(0, nowMs - Date.parse(activeSession.started_at))
    : 0;
  const activeTargetMs = activeSession ? activeSession.target_hours * 3_600_000 : 1;
  const completedFasts = sessions.filter((s) => s.ended_at !== null).slice(0, 5);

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

      {/* Jejum Intermitente */}
      <section
        className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.meals.cardTopBorder}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
            >
              <Clock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">Jejum</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSession
                  ? `Meta ativa: ${activeSession.target_hours}h`
                  : 'Escolha uma janela e acompanhe o tempo decorrido'}
              </p>
            </div>
          </div>

          {!activeSession && (
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label="Meta de jejum em horas"
            >
              {FASTING_PRESETS.map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  disabled={fastingBusy}
                  onClick={() => setTargetHours(hrs)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    targetHours === hrs
                      ? 'bg-orange-600 text-white dark:bg-orange-500'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {hrs}h
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col items-center gap-4">
          <p className="text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
            {activeSession ? formatElapsedMs(activeElapsedMs) : '00:00:00'}
          </p>

          {activeSession && (
            <div className="w-full max-w-md">
              <ProgressBar
                completed={Math.min(activeElapsedMs, activeTargetMs)}
                total={activeTargetMs}
                label={`Progresso do jejum (${activeSession.target_hours}h)`}
                barClassName={MODULE_THEMES.meals.progressBar}
              />
            </div>
          )}

          {!activeSession ? (
            <button
              type="button"
              disabled={fastingBusy}
              onClick={() => void handleStartFasting()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
            >
              <Play className="h-4 w-4" strokeWidth={1.75} />
              {fastingBusy ? 'Iniciando...' : `Iniciar jejum (${targetHours}h)`}
            </button>
          ) : (
            <button
              type="button"
              disabled={fastingBusy}
              onClick={() => void handleEndFasting()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <Square className="h-3.5 w-3.5" strokeWidth={1.75} />
              {fastingBusy ? 'Encerrando...' : 'Encerrar jejum'}
            </button>
          )}
        </div>

        {completedFasts.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Últimos jejuns concluídos
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              {completedFasts.map((fast) => {
                const durMs = Math.max(
                  0,
                  Date.parse(fast.ended_at!) - Date.parse(fast.started_at)
                );
                const hrs = (durMs / 3_600_000).toFixed(1).replace('.', ',');
                return (
                  <li
                    key={fast.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40"
                  >
                    <span className="text-slate-600 dark:text-slate-300">
                      Meta {fast.target_hours}h
                    </span>
                    <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                      {hrs}h concluídas
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Hidratação */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400"
            >
              <Droplets className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Hidratação de Hoje
              </h2>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {currentWaterMl} ml de {currentGoalMl} ml
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveGoal} className="flex items-center gap-1.5">
            <input
              type="number"
              min={250}
              max={20000}
              step={50}
              value={goalInput}
              onChange={(event) => setGoalInput(event.target.value)}
              aria-label="Meta diária de água em ml"
              className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={waterBusy}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Meta ml
            </button>
          </form>
        </div>

        <div className="mt-4">
          <ProgressBar
            completed={Math.min(currentWaterMl, currentGoalMl)}
            total={currentGoalMl}
            label="Progresso de hidratação"
            barClassName="bg-sky-600 dark:bg-sky-500"
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={waterBusy}
            onClick={() => void updateWater(currentWaterMl + 250)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            250 ml
          </button>
          <button
            type="button"
            disabled={waterBusy}
            onClick={() => void updateWater(currentWaterMl + 500)}
            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            500 ml
          </button>
          {currentWaterMl > 0 && (
            <button
              type="button"
              disabled={waterBusy}
              onClick={() => void updateWater(currentWaterMl - 250)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Minus className="h-3.5 w-3.5" strokeWidth={2} />
              250 ml
            </button>
          )}
        </div>
      </section>

      {/* Sono */}
      <SleepTrackerCard token={token} onUnauthorized={onUnauthorized} />
    </div>
  );
}
