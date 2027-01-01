import { useEffect, useState } from 'react';
import { BookOpen, Pause, Play, RotateCcw, Timer } from 'lucide-react';

interface ReadingTimerCardProps {
  bookTitle?: string | null;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ReadingTimerCard({ bookTitle }: ReadingTimerCardProps) {
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const running = startedAtMs !== null;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [running]);

  const elapsedMs =
    startedAtMs !== null
      ? accumulatedMs + Math.max(0, nowMs - startedAtMs)
      : accumulatedMs;
  const elapsedSec = Math.floor(elapsedMs / 1000);

  const handleToggle = () => {
    const now = Date.now();
    if (startedAtMs !== null) {
      setAccumulatedMs((prev) => prev + Math.max(0, now - startedAtMs));
      setStartedAtMs(null);
    } else {
      setStartedAtMs(now);
      setNowMs(now);
    }
  };

  const handleReset = () => {
    setStartedAtMs(null);
    setAccumulatedMs(0);
  };

  return (
    <section
      aria-label="Timer de sessão de leitura"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300"
        >
          <Timer className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Timer de leitura
          </p>
          <p className="flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
            <BookOpen className="h-3 w-3 shrink-0" strokeWidth={1.75} />
            {bookTitle ? `Lendo: ${bookTitle}` : 'Cronômetro local de sessão'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span
          aria-live="polite"
          className="min-w-14 text-right font-mono text-base font-bold tabular-nums text-violet-700 dark:text-violet-300"
        >
          {formatSeconds(elapsedSec)}
        </span>
        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400"
        >
          {running ? (
            <>
              <Pause className="h-3.5 w-3.5" strokeWidth={2} />
              Pausar
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              {elapsedSec > 0 ? 'Retomar' : 'Iniciar'}
            </>
          )}
        </button>
        {elapsedSec > 0 && (
          <button
            type="button"
            onClick={handleReset}
            aria-label="Zerar timer de leitura"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </section>
  );
}
