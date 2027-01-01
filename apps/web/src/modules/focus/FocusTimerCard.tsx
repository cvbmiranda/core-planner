import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  GraduationCap,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from 'lucide-react';
import type {
  CreateFocusSessionRequest,
  FocusSession,
  StudyGoal,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';
import { AppSelect } from '../../shared/components/AppSelect';

interface TimerPreset {
  id: string;
  label: string;
  minutes: number;
  kind: 'focus' | 'break';
}

const TIMER_PRESETS: readonly TimerPreset[] = [
  { id: 'focus-25', label: 'Foco 25m', minutes: 25, kind: 'focus' },
  { id: 'focus-50', label: 'Profundo 50m', minutes: 50, kind: 'focus' },
  { id: 'focus-15', label: 'Rápido 15m', minutes: 15, kind: 'focus' },
  { id: 'break-5', label: 'Pausa 5m', minutes: 5, kind: 'break' },
  { id: 'break-15', label: 'Pausa 15m', minutes: 15, kind: 'break' },
];

interface FocusTimerCardProps {
  sessionsToday: FocusSession[];
  activeGoals: StudyGoal[];
  selectedGoalId: string;
  onSelectGoalId: (goalId: string) => void;
  onCompleteSession: (
    payload: CreateFocusSessionRequest,
    linkedGoalId?: string
  ) => Promise<void>;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationPtBR(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}min`;
}

export function FocusTimerCard({
  sessionsToday,
  activeGoals,
  selectedGoalId,
  onSelectGoalId,
  onCompleteSession,
}: FocusTimerCardProps) {
  const [preset, setPreset] = useState<TimerPreset>(TIMER_PRESETS[0]);
  const [label, setLabel] = useState('');
  const [remainingMs, setRemainingMs] = useState<number>(25 * 60 * 1000);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const endTimeRef = useRef<number | null>(null);
  const runIdRef = useRef(0);
  const completedRunIdRef = useRef<number | null>(null);

  const totalMs = preset.minutes * 60 * 1000;
  const elapsedMs = Math.max(0, totalMs - remainingMs);
  const progressRatio = totalMs > 0 ? Math.min(1, elapsedMs / totalMs) : 0;
  const progressPct = Math.round(progressRatio * 100);
  const isBreak = preset.kind === 'break';

  const selectedGoal = activeGoals.find((g) => g.id === selectedGoalId) ?? null;
  const totalMinutesToday = sessionsToday.reduce(
    (sum, session) => sum + session.duration_minutes,
    0
  );

  // SVG Ring geometry
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

  const completeCurrentRun = useCallback(
    async (
      runId: number,
      completedPreset: TimerPreset,
      completedLabel: string,
      goalId: string,
      goalTitle: string | null
    ) => {
      if (completedRunIdRef.current === runId) {
        return;
      }
      completedRunIdRef.current = runId;
      endTimeRef.current = null;
      setRunning(false);
      setRemainingMs(0);
      setError(null);
      setFeedback(null);

      if (completedPreset.kind === 'break') {
        setFeedback(
          `Pausa de ${completedPreset.minutes} min concluída. Pronto para voltar!`
        );
        return;
      }

      setSaving(true);
      try {
        const finalLabel = completedLabel.trim() || goalTitle || 'Sessão de foco';
        await onCompleteSession(
          {
            label: finalLabel,
            duration_minutes: completedPreset.minutes,
            session_date: getLocalTodayKey(),
          },
          goalId || undefined
        );
        setFeedback(
          goalTitle
            ? `Sessão de ${completedPreset.minutes} min registrada e somada em "${goalTitle}".`
            : `Sessão de ${completedPreset.minutes} min registrada com sucesso.`
        );
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : 'Não foi possível salvar a sessão de foco.'
        );
      } finally {
        setSaving(false);
      }
    },
    [onCompleteSession]
  );

  useEffect(() => {
    if (!running) {
      return;
    }

    const activeRunId = runIdRef.current;
    const activePreset = preset;
    const activeLabel = label;
    const activeGoalId = selectedGoalId;
    const activeGoalTitle = selectedGoal?.title ?? null;

    const tick = () => {
      const targetEnd = endTimeRef.current;
      if (targetEnd === null) return;
      const nextRemaining = Math.max(0, targetEnd - Date.now());
      setRemainingMs(nextRemaining);
      if (nextRemaining <= 0) {
        void completeCurrentRun(
          activeRunId,
          activePreset,
          activeLabel,
          activeGoalId,
          activeGoalTitle
        );
      }
    };

    const intervalId = window.setInterval(tick, 500);
    const handleVisibility = () => {
      if (!document.hidden) {
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [running, preset, label, selectedGoalId, selectedGoal?.title, completeCurrentRun]);

  const handleSelectPreset = (next: TimerPreset) => {
    if (running || saving) return;
    runIdRef.current += 1;
    completedRunIdRef.current = null;
    endTimeRef.current = null;
    setPreset(next);
    setRemainingMs(next.minutes * 60 * 1000);
    setFeedback(null);
    setError(null);
  };

  const handleStart = () => {
    if (saving || running) return;
    const baseMs = remainingMs > 0 ? remainingMs : preset.minutes * 60 * 1000;
    if (remainingMs <= 0) {
      runIdRef.current += 1;
      completedRunIdRef.current = null;
    }
    endTimeRef.current = Date.now() + baseMs;
    setRemainingMs(baseMs);
    setFeedback(null);
    setError(null);
    setRunning(true);
  };

  const handlePause = () => {
    if (!running) return;
    if (endTimeRef.current !== null) {
      setRemainingMs(Math.max(0, endTimeRef.current - Date.now()));
    }
    endTimeRef.current = null;
    setRunning(false);
  };

  const handleReset = () => {
    if (saving) return;
    runIdRef.current += 1;
    completedRunIdRef.current = null;
    endTimeRef.current = null;
    setRunning(false);
    setRemainingMs(preset.minutes * 60 * 1000);
    setFeedback(null);
    setError(null);
  };

  return (
    <section
      id="focus-timer-section"
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardTopBorder}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isBreak
                ? 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300'
                : MODULE_THEMES.habits.iconPill
            }`}
          >
            {isBreak ? (
              <Coffee className="h-4.5 w-4.5" strokeWidth={1.75} />
            ) : (
              <Timer className="h-4.5 w-4.5" strokeWidth={1.75} />
            )}
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Timer de Foco &amp; Pomodoro
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {totalMinutesToday > 0
                ? `${formatDurationPtBR(totalMinutesToday)} focados hoje (${sessionsToday.length} ${sessionsToday.length === 1 ? 'ciclo' : 'ciclos'})`
                : 'Conclua um ciclo para registrar no histórico e somar no seu objetivo'}
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Modo do timer"
        >
          {TIMER_PRESETS.map((item) => {
            const active = preset.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={running || saving}
                onClick={() => handleSelectPreset(item)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  active
                    ? item.kind === 'break'
                      ? 'bg-sky-600 text-white dark:bg-sky-500'
                      : 'bg-emerald-600 text-white dark:bg-emerald-500'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
        {/* Ring Clock */}
        <div className="flex flex-col items-center justify-center md:col-span-5">
          <div className="relative flex h-40 w-40 items-center justify-center">
            <svg
              className="h-full w-full -rotate-90"
              viewBox="0 0 152 152"
              aria-hidden="true"
            >
              <circle
                cx="76"
                cy="76"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                className="stroke-slate-100 dark:stroke-slate-800"
              />
              <circle
                cx="76"
                cy="76"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className={`transition-[stroke-dashoffset] duration-300 ${
                  isBreak
                    ? 'stroke-sky-500 dark:stroke-sky-400'
                    : 'stroke-emerald-500 dark:stroke-emerald-400'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <p
                aria-live="off"
                className="text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100"
              >
                {formatClock(remainingMs / 1000)}
              </p>
              <span className="mt-0.5 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                {formatClock(elapsedMs / 1000)} / {formatClock(totalMs / 1000)} (
                {progressPct}%)
              </span>
            </div>
          </div>
        </div>

        {/* Controls & Linked Study Goal */}
        <div className="space-y-3 md:col-span-7">
          {!isBreak && activeGoals.length > 0 && (
            <div>
              <label
                htmlFor="focus-study-goal-select"
                className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <GraduationCap
                  className="h-3.5 w-3.5 text-emerald-500"
                  strokeWidth={1.75}
                />
                Objetivo de estudo vinculado (soma tempo automaticamente)
              </label>
              <AppSelect
                id="focus-study-goal-select"
                disabled={running || saving}
                value={selectedGoalId}
                onChange={(e) => onSelectGoalId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">Sessão livre (sem objetivo vinculado)</option>
                {activeGoals.map((goal) => (
                  <option key={goal.id} value={goal.id}>
                    {goal.title}
                    {goal.category ? ` · ${goal.category}` : ''}
                  </option>
                ))}
              </AppSelect>
            </div>
          )}

          <div>
            <label
              htmlFor="focus-label-input"
              className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              {isBreak
                ? 'Nota da pausa (opcional)'
                : 'Tópico ou atividade da sessão (opcional)'}
            </label>
            <input
              id="focus-label-input"
              type="text"
              maxLength={120}
              disabled={running || saving}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={
                selectedGoal
                  ? `Ex.: Revisão de ${selectedGoal.title}`
                  : 'Ex.: Resolver exercícios, ler capítulo 3...'
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {!running ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleStart}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
                  isBreak
                    ? 'bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400'
                    : 'bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400'
                }`}
              >
                <Play className="h-4 w-4" strokeWidth={2} />
                {remainingMs < totalMs && remainingMs > 0
                  ? 'Continuar'
                  : isBreak
                    ? 'Iniciar pausa'
                    : 'Iniciar foco'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-5 py-2 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <Pause className="h-4 w-4" strokeWidth={2} />
                Pausar
              </button>
            )}

            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
              Reiniciar
            </button>
          </div>
        </div>
      </div>

      {sessionsToday.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            Ciclos concluídos hoje
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sessionsToday.slice(0, 6).map((s) => (
              <span
                key={s.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-1 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-3 w-3 shrink-0" strokeWidth={2} />
                <span className="max-w-[160px] truncate font-medium">{s.label}</span>
                <span className="font-semibold tabular-nums">{s.duration_minutes}m</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{feedback}</span>
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}
    </section>
  );
}
