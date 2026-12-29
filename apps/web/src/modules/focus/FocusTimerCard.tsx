import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import type { CreateFocusSessionRequest, FocusSession } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';

const PRESET_MINUTES = [25, 50, 15] as const;

interface FocusTimerCardProps {
  sessionsToday: FocusSession[];
  onCompleteSession: (payload: CreateFocusSessionRequest) => Promise<void>;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerCard({
  sessionsToday,
  onCompleteSession,
}: FocusTimerCardProps) {
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [label, setLabel] = useState('');
  const [remainingMs, setRemainingMs] = useState<number>(25 * 60 * 1000);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const endTimeRef = useRef<number | null>(null);
  const runIdRef = useRef(0);
  const completedRunIdRef = useRef<number | null>(null);

  const totalMs = durationMinutes * 60 * 1000;
  const elapsedMs = Math.max(0, totalMs - remainingMs);
  const totalMinutesToday = sessionsToday.reduce(
    (sum, session) => sum + session.duration_minutes,
    0
  );

  const completeCurrentRun = useCallback(
    async (runId: number, completedDuration: number, completedLabel: string) => {
      if (completedRunIdRef.current === runId) {
        return;
      }
      completedRunIdRef.current = runId;
      endTimeRef.current = null;
      setRunning(false);
      setRemainingMs(0);
      setSaving(true);
      setError(null);
      setFeedback(null);

      try {
        await onCompleteSession({
          label: completedLabel.trim() || 'Sessão de foco',
          duration_minutes: completedDuration,
          session_date: getLocalTodayKey(),
        });
        setFeedback(`Sessão de ${completedDuration} min registrada com sucesso.`);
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
    const activeDuration = durationMinutes;
    const activeLabel = label;

    const tick = () => {
      const targetEnd = endTimeRef.current;
      if (targetEnd === null) return;
      const nextRemaining = Math.max(0, targetEnd - Date.now());
      setRemainingMs(nextRemaining);
      if (nextRemaining <= 0) {
        void completeCurrentRun(activeRunId, activeDuration, activeLabel);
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
  }, [running, durationMinutes, label, completeCurrentRun]);

  const handleSelectPreset = (minutes: number) => {
    if (running || saving) return;
    runIdRef.current += 1;
    completedRunIdRef.current = null;
    endTimeRef.current = null;
    setDurationMinutes(minutes);
    setRemainingMs(minutes * 60 * 1000);
    setFeedback(null);
    setError(null);
  };

  const handleStart = () => {
    if (saving || running) return;
    const baseMs = remainingMs > 0 ? remainingMs : durationMinutes * 60 * 1000;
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
    setRemainingMs(durationMinutes * 60 * 1000);
    setFeedback(null);
    setError(null);
  };

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardTopBorder}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
          >
            <Timer className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Timer de Foco</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {totalMinutesToday > 0
                ? `${totalMinutesToday} min concluídos hoje (${sessionsToday.length} ${sessionsToday.length === 1 ? 'sessão' : 'sessões'})`
                : 'Conclua um ciclo para registrar no histórico do dia'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Duração">
          {PRESET_MINUTES.map((mins) => (
            <button
              key={mins}
              type="button"
              disabled={running || saving}
              onClick={() => handleSelectPreset(mins)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                durationMinutes === mins
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {mins}m
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col items-center gap-4">
        <p
          aria-live="off"
          className="text-4xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100"
        >
          {formatClock(remainingMs / 1000)}
        </p>

        <div className="w-full max-w-md">
          <ProgressBar
            completed={elapsedMs}
            total={totalMs}
            label="Progresso da sessão de foco"
            barClassName={MODULE_THEMES.habits.progressBar}
          />
        </div>

        <input
          type="text"
          maxLength={120}
          disabled={running || saving}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Em que você vai focar? (opcional)"
          aria-label="Rótulo da sessão de foco"
          className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
        />

        <div className="flex flex-wrap items-center justify-center gap-2">
          {!running ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-400"
            >
              <Play className="h-4 w-4" strokeWidth={1.75} />
              {remainingMs < totalMs && remainingMs > 0 ? 'Continuar' : 'Iniciar foco'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              <Pause className="h-4 w-4" strokeWidth={1.75} />
              Pausar
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            Reiniciar
          </button>
        </div>
      </div>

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
          className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}
    </section>
  );
}
