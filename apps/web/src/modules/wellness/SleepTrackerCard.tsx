import { useEffect, useState, type FormEvent } from 'react';
import { BedDouble, CheckCircle2, MoonStar, Sunrise } from 'lucide-react';
import type { DailyHealthLog } from '@core-planner/shared-types';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import {
  addLocalDays,
  formatLocalDatePtBR,
  getActiveTimeZone,
  getLocalTodayKey,
  parseLocalDateKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { fetchSleepLogs, upsertSleepLogApi } from './wellness.api';
import { AppDatePicker } from '../../shared/components/AppDatePicker';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

function formatMinutesAsHours(minutes: number): string {
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const sign = minutes < 0 ? '-' : '';
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${String(m).padStart(2, '0')}m`;
}

function calcHoursFromBedWake(bedtime: string, waketime: string): number | null {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = waketime.split(':').map(Number);
  if (
    !Number.isFinite(bh) ||
    !Number.isFinite(bm) ||
    !Number.isFinite(wh) ||
    !Number.isFinite(wm)
  ) {
    return null;
  }
  const bedMin = bh * 60 + bm;
  let wakeMin = wh * 60 + wm;
  if (wakeMin <= bedMin) {
    wakeMin += 24 * 60;
  }
  const diffMin = wakeMin - bedMin;
  if (diffMin <= 0 || diffMin > 24 * 60) return null;
  return Number((diffMin / 60).toFixed(2));
}

const SLEEP_PRESETS = [6, 7, 7.5, 8, 9] as const;

interface SleepTrackerCardProps {
  token: string;
  onUnauthorized: () => void;
  onLogsLoaded?: (logs: DailyHealthLog[]) => void;
}

export function SleepTrackerCard({
  token,
  onUnauthorized,
  onLogsLoaded,
}: SleepTrackerCardProps) {
  const todayKey = getLocalTodayKey();
  const yesterdayKey = addLocalDays(todayKey, -1);
  const tz = getActiveTimeZone();
  const cacheKey = `wellness:sleep:${todayKey}:${tz}`;

  const cached = getCached<DailyHealthLog[]>(cacheKey);
  const [logs, setLogs] = useState<DailyHealthLog[]>(() => cached ?? []);
  const [selectedDate, setSelectedDate] = useState<string>(yesterdayKey);
  const selectedLog = logs.find((l) => l.log_date === selectedDate) ?? null;

  const [hoursInput, setHoursInput] = useState<string>(() =>
    selectedLog && selectedLog.sleep_minutes > 0
      ? (selectedLog.sleep_minutes / 60).toFixed(1).replace(/\.0$/, '')
      : ''
  );
  const [goalHoursInput, setGoalHoursInput] = useState<string>(() =>
    String(Math.round((selectedLog?.sleep_goal_minutes ?? 480) / 60))
  );
  const [bedtime, setBedtime] = useState('23:00');
  const [waketime, setWaketime] = useState('07:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectDateAndSyncInputs = (
    dateKey: string,
    sourceLogs: DailyHealthLog[] = logs
  ) => {
    setSelectedDate(dateKey);
    const match = sourceLogs.find((l) => l.log_date === dateKey);
    setHoursInput(
      match && match.sleep_minutes > 0
        ? (match.sleep_minutes / 60).toFixed(1).replace(/\.0$/, '')
        : ''
    );
    if (match?.sleep_goal_minutes) {
      setGoalHoursInput(String(Math.round(match.sleep_goal_minutes / 60)));
    }
    setError(null);
  };

  useEffect(() => {
    let cancelled = false;
    fetchSleepLogs(token, 14)
      .then((loaded) => {
        if (cancelled) return;
        setCached(cacheKey, loaded);
        setLogs(loaded);
        onLogsLoaded?.(loaded);
        const current = loaded.find((l) => l.log_date === yesterdayKey);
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
  }, [token, yesterdayKey, cacheKey, onUnauthorized, onLogsLoaded]);

  const applyBedWakeCalc = (nextBed: string, nextWake: string) => {
    const computed = calcHoursFromBedWake(nextBed, nextWake);
    if (computed !== null) {
      setHoursInput(String(computed).replace('.', ','));
    }
  };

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
      const saved = await upsertSleepLogApi(token, selectedDate, {
        sleep_minutes: sleepMinutes,
        sleep_goal_minutes: goalMinutes,
      });
      setLogs((prev) => {
        const filtered = prev.filter((item) => item.log_date !== saved.log_date);
        const next = [saved, ...filtered].sort((a, b) =>
          b.log_date.localeCompare(a.log_date)
        );
        setCached(cacheKey, next);
        onLogsLoaded?.(next);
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

  const currentMinutes = selectedLog?.sleep_minutes ?? 0;
  const currentGoalMinutes = selectedLog?.sleep_goal_minutes ?? 480;
  const pct =
    currentGoalMinutes > 0
      ? Math.min(100, Math.round((currentMinutes / currentGoalMinutes) * 100))
      : 0;
  const metSelected = currentMinutes >= currentGoalMinutes && currentGoalMinutes > 0;

  // Last 7 completed nights (ending yesterday)
  const byDate = new Map(logs.map((l) => [l.log_date, l]));
  const last7Days: Array<{
    dateKey: string;
    shortDay: string;
    minutes: number;
    goalMinutes: number;
  }> = [];
  for (let offset = -7; offset <= -1; offset += 1) {
    const key = addLocalDays(todayKey, offset);
    const entry = byDate.get(key);
    const dt = parseLocalDateKey(key);
    const shortDay = dt
      .toLocaleDateString('pt-BR', { weekday: 'short' })
      .replace('.', '')
      .slice(0, 3);
    last7Days.push({
      dateKey: key,
      shortDay: shortDay.charAt(0).toUpperCase() + shortDay.slice(1),
      minutes: entry?.sleep_minutes ?? 0,
      goalMinutes: entry?.sleep_goal_minutes ?? currentGoalMinutes,
    });
  }

  const recordedDays = last7Days.filter((d) => d.minutes > 0);
  const avgMinutes =
    recordedDays.length > 0
      ? Math.round(
          recordedDays.reduce((sum, d) => sum + d.minutes, 0) / recordedDays.length
        )
      : 0;
  const weeklyBalanceMinutes = recordedDays.reduce(
    (sum, d) => sum + (d.minutes - d.goalMinutes),
    0
  );
  const maxBarMinutes = Math.max(
    currentGoalMinutes,
    ...last7Days.map((d) => d.minutes),
    540
  );

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pct / 100);

  return (
    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div>
        {/* Cabeçalho + anel de progresso */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300"
              >
                <MoonStar className="h-4.5 w-4.5" strokeWidth={1.75} />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Sono</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedDate === yesterdayKey
                    ? `Última noite (${formatLocalDatePtBR(selectedDate)})`
                    : `Noite de ${formatLocalDatePtBR(selectedDate)}`}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {formatMinutesAsHours(currentMinutes)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                de {formatMinutesAsHours(currentGoalMinutes)}
              </span>
              {metSelected && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Meta batida
                </span>
              )}
            </div>
          </div>

          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg viewBox="0 0 84 84" className="h-20 w-20 -rotate-90" aria-hidden="true">
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                strokeWidth="7"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <circle
                cx="42"
                cy="42"
                r={ringRadius}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="stroke-indigo-600 transition-[stroke-dashoffset] duration-300 dark:stroke-indigo-400"
              />
            </svg>
            <span className="absolute text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
              {pct}%
            </span>
          </div>
        </div>

        {/* Calculadora por horário de dormir e acordar */}
        <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            Calcular pelo horário
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <BedDouble className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Dormiu
              </span>
              <AppTimePicker
                value={bedtime}
                onChange={(e) => {
                  setBedtime(e.target.value);
                  applyBedWakeCalc(e.target.value, waketime);
                }}
                className="ml-auto bg-transparent text-xs font-semibold tabular-nums focus:outline-none"
              />
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <Sunrise className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Acordou
              </span>
              <AppTimePicker
                value={waketime}
                onChange={(e) => {
                  setWaketime(e.target.value);
                  applyBedWakeCalc(bedtime, e.target.value);
                }}
                className="ml-auto bg-transparent text-xs font-semibold tabular-nums focus:outline-none"
              />
            </label>
          </div>
        </div>

        {/* Presets rápidos de horas */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Atalhos:</span>
          {SLEEP_PRESETS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHoursInput(String(h).replace('.', ','))}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/50"
            >
              {String(h).replace('.', ',')}h
            </button>
          ))}
        </div>

        {/* Formulário de registro com seletor de data (dias anteriores) */}
        <form onSubmit={handleSave} className="mt-3 flex flex-wrap items-end gap-2">
          <div className="w-36">
            <label
              htmlFor="sleep-date-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Noite do dia
            </label>
            <AppDatePicker
              id="sleep-date-input"
              max={yesterdayKey}
              required
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value) {
                  selectDateAndSyncInputs(event.target.value);
                }
              }}
              className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="w-24">
            <label
              htmlFor="sleep-hours-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Dormiu (h)
            </label>
            <input
              id="sleep-hours-input"
              type="text"
              inputMode="decimal"
              required
              value={hoursInput}
              onChange={(event) => setHoursInput(event.target.value)}
              placeholder="Ex.: 7,5"
              className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="w-20">
            <label
              htmlFor="sleep-goal-input"
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
            >
              Meta (h)
            </label>
            <input
              id="sleep-goal-input"
              type="text"
              inputMode="decimal"
              required
              value={goalHoursInput}
              onChange={(event) => setGoalHoursInput(event.target.value)}
              placeholder="8"
              className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="min-h-9 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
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
      </div>

      {/* Controle visual rápido de duração do sono (slider em passos de 15 min) */}
      <div className="mt-4 rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label
            htmlFor="sleep-duration-slider"
            className="font-semibold text-indigo-900 dark:text-indigo-200"
          >
            Ajuste rápido da noite
          </label>
          <span className="font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
            {formatMinutesAsHours(
              Math.round((Number(hoursInput.replace(',', '.')) || 0) * 60)
            )}
          </span>
        </div>
        <input
          id="sleep-duration-slider"
          type="range"
          min={180}
          max={720}
          step={15}
          value={Math.min(
            720,
            Math.max(180, Math.round((Number(hoursInput.replace(',', '.')) || 0) * 60))
          )}
          onChange={(e) => {
            const total = Number(e.target.value);
            const decimalHours = (total / 60).toFixed(2).replace(/\.?0+$/, '');
            setHoursInput(decimalHours);
          }}
          className="mt-2 h-2 w-full cursor-pointer accent-indigo-600 dark:accent-indigo-400"
        />
        <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          <span>3h</span>
          <span>Meta: {formatMinutesAsHours(currentGoalMinutes)}</span>
          <span>12h</span>
        </div>
      </div>

      {/* Gráfico semanal de 7 dias + estatísticas */}
      <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            Últimas 7 noites (clique para editar)
          </span>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Média:{' '}
              <strong className="tabular-nums text-slate-800 dark:text-slate-100">
                {avgMinutes > 0 ? formatMinutesAsHours(avgMinutes) : '—'}
              </strong>
            </span>
            {recordedDays.length > 0 && (
              <span>
                Saldo:{' '}
                <strong
                  className={`tabular-nums ${
                    weeklyBalanceMinutes >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {weeklyBalanceMinutes > 0 ? '+' : ''}
                  {formatMinutesAsHours(weeklyBalanceMinutes)}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {last7Days.map((day) => {
            const heightPct =
              day.minutes > 0
                ? Math.max(12, Math.round((day.minutes / maxBarMinutes) * 100))
                : 4;
            const met = day.minutes >= day.goalMinutes && day.minutes > 0;
            const isSelected = day.dateKey === selectedDate;
            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => selectDateAndSyncInputs(day.dateKey)}
                aria-pressed={isSelected}
                title={`${formatLocalDatePtBR(day.dateKey)}: ${day.minutes > 0 ? formatMinutesAsHours(day.minutes) : 'Sem registro'}`}
                className="group flex flex-col items-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                <div
                  className={`flex h-16 w-full items-end justify-center rounded-md p-1 transition-all ${
                    isSelected
                      ? 'bg-indigo-50 ring-2 ring-indigo-500 dark:bg-indigo-950/60 dark:ring-indigo-400'
                      : 'bg-slate-100/80 group-hover:bg-slate-200/70 dark:bg-slate-800/60 dark:group-hover:bg-slate-800'
                  }`}
                >
                  <div
                    className={`w-full rounded-sm transition-all ${
                      day.minutes === 0
                        ? 'bg-slate-200 dark:bg-slate-700'
                        : met
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-indigo-500 dark:bg-indigo-400'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    isSelected
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {day.shortDay}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
