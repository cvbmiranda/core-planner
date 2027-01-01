import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Minus,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import type { DailyHealthLog, FastingSession } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { AppDatePicker } from '../../shared/components/AppDatePicker';
import { AppTimePicker } from '../../shared/components/AppTimePicker';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
  getActiveTimeZone,
  getLocalTodayKey,
  parseLocalDateKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { SleepTrackerCard } from './SleepTrackerCard';
import { InteractiveWaterCup } from './InteractiveWaterCup';
import {
  deleteFastingApi,
  endFastingApi,
  fetchFastingSessions,
  fetchWaterLog,
  startFastingApi,
  upsertWaterLogApi,
} from './wellness.api';

const FASTING_PRESETS = [12, 14, 16, 18, 24] as const;
const WATER_GOAL_PRESETS = [2000, 2500, 3000] as const;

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
  const [recentHealthLogs, setRecentHealthLogs] = useState<DailyHealthLog[]>([]);
  const [targetHours, setTargetHours] = useState<number>(16);
  const [customStartAt, setCustomStartAt] = useState<string>('');
  const [goalInput, setGoalInput] = useState<string>(() =>
    String(cachedWater?.water_goal_ml ?? 2000)
  );
  const [customMlInput, setCustomMlInput] = useState('');
  const [fastingExpanded, setFastingExpanded] = useState<boolean>(() =>
    Boolean(cachedFasting?.some((s) => s.ended_at === null))
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [loading, setLoading] = useState<boolean>(() => cachedWater === null);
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
        if (loadedSessions.some((s) => s.ended_at === null)) {
          setFastingExpanded(true);
        }
        if (loadedWater) {
          setGoalInput(String(loadedWater.water_goal_ml));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar dados de hidratação.');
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
    if (!Number.isInteger(targetHours) || targetHours < 1 || targetHours > 72) {
      setError('Informe uma meta de jejum entre 1h e 72h.');
      return;
    }

    let startedAtIso: string | undefined;
    if (customStartAt.trim()) {
      const parsed = new Date(customStartAt);
      if (Number.isNaN(parsed.getTime())) {
        setError('Horário de início inválido.');
        return;
      }
      startedAtIso = parsed.toISOString();
    }

    setFastingBusy(true);
    setError(null);
    try {
      const created = await startFastingApi(token, {
        target_hours: targetHours,
        ...(startedAtIso ? { started_at: startedAtIso } : {}),
      });
      setSessions((prev) => [created, ...prev]);
      setCustomStartAt('');
      setNowMs(Date.now());
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao iniciar jejum.');
    } finally {
      setFastingBusy(false);
    }
  };

  const handleDeleteFasting = async (sessionId: string) => {
    if (fastingBusy) return;
    setFastingBusy(true);
    setError(null);
    try {
      await deleteFastingApi(token, sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      invalidateCachePrefix('wellness:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir jejum.');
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
      setRecentHealthLogs((prev) => {
        const filtered = prev.filter((item) => item.log_date !== saved.log_date);
        return [saved, ...filtered];
      });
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

  const handleAddCustomMl = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number(customMlInput);
    if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 5000) {
      setError('Informe uma quantidade entre 1 ml e 5000 ml.');
      return;
    }
    setCustomMlInput('');
    void updateWater((waterLog?.water_ml ?? 0) + parsed);
  };

  const currentWaterMl = waterLog?.water_ml ?? 0;
  const currentGoalMl = waterLog?.water_goal_ml ?? 2000;
  const waterPct =
    currentGoalMl > 0
      ? Math.min(100, Math.round((currentWaterMl / currentGoalMl) * 100))
      : 0;
  const remainingMl = Math.max(0, currentGoalMl - currentWaterMl);
  const cupsTotal = Math.min(12, Math.max(4, Math.ceil(currentGoalMl / 250)));
  const cupsFilled = Math.min(cupsTotal, Math.floor(currentWaterMl / 250));

  const last7Water = useMemo(() => {
    const byDate = new Map(recentHealthLogs.map((l) => [l.log_date, l]));
    if (waterLog) byDate.set(waterLog.log_date, waterLog);
    const items: Array<{
      dateKey: string;
      shortDay: string;
      ml: number;
      goalMl: number;
    }> = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const key = addLocalDays(todayKey, offset);
      const entry = byDate.get(key);
      const dt = parseLocalDateKey(key);
      const shortDay = dt
        .toLocaleDateString('pt-BR', { weekday: 'short' })
        .replace('.', '')
        .slice(0, 3);
      items.push({
        dateKey: key,
        shortDay: shortDay.charAt(0).toUpperCase() + shortDay.slice(1),
        ml: entry?.water_ml ?? 0,
        goalMl: entry?.water_goal_ml ?? currentGoalMl,
      });
    }
    return items;
  }, [recentHealthLogs, waterLog, todayKey, currentGoalMl]);

  const recordedWaterDays = last7Water.filter((d) => d.ml > 0);
  const avgWaterMl =
    recordedWaterDays.length > 0
      ? Math.round(
          recordedWaterDays.reduce((sum, d) => sum + d.ml, 0) / recordedWaterDays.length
        )
      : 0;
  const maxWaterBar = Math.max(currentGoalMl, ...last7Water.map((d) => d.ml), 2000);

  if (loading && !waterLog) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Carregando água e sono...
      </div>
    );
  }

  const activeElapsedMs = activeSession
    ? Math.max(0, nowMs - Date.parse(activeSession.started_at))
    : 0;
  const activeTargetMs = activeSession ? activeSession.target_hours * 3_600_000 : 1;
  const completedFasts = sessions.filter((s) => s.ended_at !== null).slice(0, 4);

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - waterPct / 100);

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

      {/* Foco principal: Hidratação & Sono lado a lado */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* HIDRATAÇÃO COMPLETA */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400"
                  >
                    <Droplets className="h-4.5 w-4.5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">Hidratação</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {remainingMl === 0
                        ? 'Meta diária concluída!'
                        : `Faltam ${remainingMl} ml para bater a meta`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
                    {currentWaterMl} ml
                  </span>
                  <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    de {currentGoalMl} ml
                  </span>
                  {remainingMl === 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Meta batida
                    </span>
                  )}
                </div>
              </div>

              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                <svg
                  viewBox="0 0 84 84"
                  className="h-20 w-20 -rotate-90"
                  aria-hidden="true"
                >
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
                    className="stroke-sky-500 transition-[stroke-dashoffset] duration-300 dark:stroke-sky-400"
                  />
                </svg>
                <span className="absolute text-xs font-bold tabular-nums text-slate-800 dark:text-slate-100">
                  {waterPct}%
                </span>
              </div>
            </div>

            {/* Copo interativo (+/- 250 ml) */}
            <div className="mt-4">
              <InteractiveWaterCup
                waterMl={currentWaterMl}
                waterGoalMl={currentGoalMl}
                busy={waterBusy}
                onAdd={(delta) => void updateWater(currentWaterMl + delta)}
                onSubtract={(delta) =>
                  void updateWater(Math.max(0, currentWaterMl - delta))
                }
              />
            </div>

            {/* Copos visuais clicáveis (250 ml cada) */}
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Copos de 250 ml</span>
                <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                  {cupsFilled}/{cupsTotal} copos
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: cupsTotal }).map((_, idx) => {
                  const filled = idx < cupsFilled;
                  return (
                    <button
                      key={`cup-${idx}`}
                      type="button"
                      disabled={waterBusy}
                      aria-label={`Definir ${(idx + 1) * 250} ml`}
                      onClick={() => void updateWater((idx + 1) * 250)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors disabled:opacity-50 ${
                        filled
                          ? 'border-sky-400 bg-sky-500/15 text-sky-600 dark:border-sky-500/60 dark:bg-sky-500/20 dark:text-sky-300'
                          : 'border-slate-200 bg-white text-slate-300 hover:border-sky-300 hover:text-sky-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600'
                      }`}
                    >
                      <Droplets
                        className={`h-3.5 w-3.5 ${filled ? 'fill-current' : ''}`}
                        strokeWidth={1.75}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Atalhos rápidos + valor customizado */}
            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {[200, 250, 500, 750].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  disabled={waterBusy}
                  onClick={() => void updateWater(currentWaterMl + ml)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
                >
                  <Plus className="h-3 w-3" strokeWidth={2.25} />
                  {ml} ml
                </button>
              ))}
              {currentWaterMl > 0 && (
                <button
                  type="button"
                  disabled={waterBusy}
                  onClick={() => void updateWater(currentWaterMl - 250)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Minus className="h-3 w-3" strokeWidth={2} />
                  250 ml
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <form onSubmit={handleAddCustomMl} className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={customMlInput}
                  onChange={(e) => setCustomMlInput(e.target.value)}
                  placeholder="+ ml livre"
                  aria-label="Adicionar quantidade personalizada em ml"
                  className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={waterBusy || !customMlInput.trim()}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Somar
                </button>
              </form>

              <form onSubmit={handleSaveGoal} className="flex items-center gap-1">
                {WATER_GOAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={waterBusy}
                    onClick={() => void updateWater(currentWaterMl, preset)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold tabular-nums transition-colors ${
                      currentGoalMl === preset
                        ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                        : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {(preset / 1000).toFixed(1).replace('.', ',')}L
                  </button>
                ))}
                <input
                  type="number"
                  min={250}
                  max={20000}
                  step={50}
                  value={goalInput}
                  onChange={(event) => setGoalInput(event.target.value)}
                  aria-label="Meta diária de água em ml"
                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  disabled={waterBusy}
                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Meta
                </button>
              </form>
            </div>
          </div>

          {/* Gráfico semanal de hidratação (7 dias) */}
          <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Últimos 7 dias
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Média:{' '}
                <strong className="tabular-nums text-slate-800 dark:text-slate-100">
                  {avgWaterMl > 0 ? `${avgWaterMl} ml` : '—'}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {last7Water.map((day) => {
                const heightPct =
                  day.ml > 0 ? Math.max(12, Math.round((day.ml / maxWaterBar) * 100)) : 4;
                const met = day.ml >= day.goalMl && day.ml > 0;
                const isToday = day.dateKey === todayKey;
                return (
                  <div
                    key={day.dateKey}
                    title={`${day.shortDay}: ${day.ml} ml`}
                    className="flex flex-col items-center gap-1"
                  >
                    <div className="flex h-16 w-full items-end justify-center rounded-md bg-slate-100/80 p-1 dark:bg-slate-800/60">
                      <div
                        className={`w-full rounded-sm transition-all ${
                          day.ml === 0
                            ? 'bg-slate-200 dark:bg-slate-700'
                            : met
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : 'bg-sky-500 dark:bg-sky-400'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-medium ${
                        isToday
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {day.shortDay}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SONO COMPLETO */}
        <SleepTrackerCard
          token={token}
          onUnauthorized={onUnauthorized}
          onLogsLoaded={setRecentHealthLogs}
        />
      </div>

      {/* Jejum Intermitente — colapsável no final */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setFastingExpanded((prev) => !prev)}
          aria-expanded={fastingExpanded}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
            >
              <Clock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight">Jejum intermitente</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeSession
                  ? `Em andamento · ${formatElapsedMs(activeElapsedMs)} (meta ${activeSession.target_hours}h)`
                  : 'Cronômetro de janela de jejum'}
              </p>
            </div>
          </div>
          {fastingExpanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {fastingExpanded && (
          <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            {!activeSession && (
              <div className="flex flex-col items-center gap-3">
                <div
                  className="flex flex-wrap items-center justify-center gap-1.5"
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
                  <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Outro:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={72}
                      value={targetHours}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) setTargetHours(Math.trunc(v));
                      }}
                      aria-label="Meta personalizada de jejum em horas"
                      className="w-12 bg-transparent text-xs font-semibold tabular-nums focus:outline-none"
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      h
                    </span>
                  </label>
                </div>

                <div className="inline-flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Início (vazio = agora):</span>
                  <AppDatePicker
                    aria-label="Data de início do jejum"
                    value={customStartAt ? customStartAt.slice(0, 10) : ''}
                    onChange={(e) => {
                      const d = e.target.value;
                      if (!d) {
                        setCustomStartAt('');
                        return;
                      }
                      const t = customStartAt.includes('T')
                        ? customStartAt.slice(11, 16)
                        : '20:00';
                      setCustomStartAt(`${d}T${t}`);
                    }}
                    className="w-36 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <AppTimePicker
                    aria-label="Horário de início do jejum"
                    value={customStartAt.includes('T') ? customStartAt.slice(11, 16) : ''}
                    onChange={(e) => {
                      const t = e.target.value;
                      if (!t) {
                        setCustomStartAt('');
                        return;
                      }
                      const d = customStartAt ? customStartAt.slice(0, 10) : todayKey;
                      setCustomStartAt(`${d}T${t}`);
                    }}
                    className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-col items-center gap-3">
              <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-50 dark:bg-orange-500 dark:hover:bg-orange-400"
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {fastingBusy ? 'Iniciando...' : `Iniciar jejum (${targetHours}h)`}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={fastingBusy}
                    onClick={() => void handleEndFasting()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    <Square className="h-3.5 w-3.5" strokeWidth={1.75} />
                    {fastingBusy ? 'Encerrando...' : 'Encerrar jejum'}
                  </button>
                  <button
                    type="button"
                    disabled={fastingBusy}
                    onClick={() => void handleDeleteFasting(activeSession.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Descartar
                  </button>
                </div>
              )}
            </div>

            {completedFasts.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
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
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 dark:bg-slate-950/40"
                      >
                        <span className="text-slate-600 dark:text-slate-300">
                          Meta {fast.target_hours}h
                        </span>
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                            {hrs}h concluídas
                          </span>
                          <button
                            type="button"
                            disabled={fastingBusy}
                            onClick={() => void handleDeleteFasting(fast.id)}
                            aria-label="Excluir registro de jejum"
                            title="Excluir jejum"
                            className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
