import { useEffect, useState, type FormEvent } from 'react';
import { MoonStar } from 'lucide-react';
import type { DailyHealthLog } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import {
  formatLocalDatePtBR,
  getActiveTimeZone,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { fetchSleepLogs, upsertSleepLogApi } from './wellness.api';

function formatMinutesAsHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}m`;
}

interface SleepTrackerCardProps {
  token: string;
  onUnauthorized: () => void;
}

export function SleepTrackerCard({ token, onUnauthorized }: SleepTrackerCardProps) {
  const todayKey = getLocalTodayKey();
  const tz = getActiveTimeZone();
  const cacheKey = `wellness:sleep:${todayKey}:${tz}`;

  const cached = getCached<DailyHealthLog[]>(cacheKey);
  const [logs, setLogs] = useState<DailyHealthLog[]>(() => cached ?? []);
  const todayLog = logs.find((l) => l.log_date === todayKey) ?? null;

  const [hoursInput, setHoursInput] = useState<string>(() =>
    todayLog && todayLog.sleep_minutes > 0
      ? (todayLog.sleep_minutes / 60).toFixed(1).replace(/\.0$/, '')
      : ''
  );
  const [goalHoursInput, setGoalHoursInput] = useState<string>(() =>
    String(Math.round((todayLog?.sleep_goal_minutes ?? 480) / 60))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSleepLogs(token, 14)
      .then((loaded) => {
        if (cancelled) return;
        setCached(cacheKey, loaded);
        setLogs(loaded);
        const current = loaded.find((l) => l.log_date === todayKey);
        if (current) {
          if (current.sleep_minutes > 0) {
            setHoursInput((current.sleep_minutes / 60).toFixed(1).replace(/\.0$/, ''));
          }
          setGoalHoursInput(String(Math.round(current.sleep_goal_minutes / 60)));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar sono.');
      });

    return () => {
      cancelled = true;
    };
  }, [token, todayKey, cacheKey, onUnauthorized]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const parsedHours = Number(hoursInput.replace(',', '.'));
    const parsedGoalHours = Number(goalHoursInput.replace(',', '.'));

    if (!Number.isFinite(parsedHours) || parsedHours < 0 || parsedHours > 24) {
      setError('Informe horas de sono válidas entre 0 e 24.');
      return;
    }
    if (
      !Number.isFinite(parsedGoalHours) ||
      parsedGoalHours < 1 ||
      parsedGoalHours > 24
    ) {
      setError('Informe uma meta de sono entre 1 e 24 horas.');
      return;
    }

    const sleepMinutes = Math.round(parsedHours * 60);
    const goalMinutes = Math.round(parsedGoalHours * 60);

    setSaving(true);
    setError(null);
    try {
      const saved = await upsertSleepLogApi(token, todayKey, {
        sleep_minutes: sleepMinutes,
        sleep_goal_minutes: goalMinutes,
      });
      setLogs((prev) => {
        const filtered = prev.filter((item) => item.log_date !== saved.log_date);
        const next = [saved, ...filtered].sort((a, b) =>
          b.log_date.localeCompare(a.log_date)
        );
        setCached(cacheKey, next);
        return next;
      });
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar sono.');
    } finally {
      setSaving(false);
    }
  };

  const currentMinutes = todayLog?.sleep_minutes ?? 0;
  const currentGoalMinutes = todayLog?.sleep_goal_minutes ?? 480;
  const historyWithSleep = logs.filter((l) => l.sleep_minutes > 0).slice(0, 7);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300"
          >
            <MoonStar className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Sono de Hoje</h2>
            <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {formatMinutesAsHours(currentMinutes)} de{' '}
              {formatMinutesAsHours(currentGoalMinutes)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <ProgressBar
          completed={Math.min(currentMinutes, currentGoalMinutes)}
          total={currentGoalMinutes}
          label="Meta de sono"
          barClassName="bg-indigo-600 dark:bg-indigo-500"
        />
      </div>

      <form onSubmit={handleSave} className="mt-4 flex flex-wrap items-end gap-2.5">
        <div className="w-28">
          <label
            htmlFor="sleep-hours-input"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
          >
            Dormiu (horas)
          </label>
          <input
            id="sleep-hours-input"
            type="text"
            inputMode="decimal"
            required
            value={hoursInput}
            onChange={(event) => setHoursInput(event.target.value)}
            placeholder="Ex.: 7,5"
            className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <div className="w-24">
          <label
            htmlFor="sleep-goal-input"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
          >
            Meta (horas)
          </label>
          <input
            id="sleep-goal-input"
            type="text"
            inputMode="decimal"
            required
            value={goalHoursInput}
            onChange={(event) => setGoalHoursInput(event.target.value)}
            placeholder="8"
            className="mt-1 min-h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="min-h-10 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          {saving ? 'Salvando...' : 'Salvar sono'}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {historyWithSleep.length > 0 && (
        <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Histórico recente
          </h3>
          <ul className="mt-2 space-y-1.5 text-xs">
            {historyWithSleep.map((item) => {
              const metGoal = item.sleep_minutes >= item.sleep_goal_minutes;
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-950/40"
                >
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatLocalDatePtBR(item.log_date)}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      metGoal
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {formatMinutesAsHours(item.sleep_minutes)} /{' '}
                    {formatMinutesAsHours(item.sleep_goal_minutes)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
