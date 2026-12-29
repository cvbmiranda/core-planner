import { useEffect, useRef, useState } from 'react';
import { Play, Square, Wind } from 'lucide-react';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

type BreathingMode = 'box' | '478';

interface BreathingStep {
  label: string;
  seconds: number;
}

const BREATHING_PATTERNS: Record<
  BreathingMode,
  { name: string; steps: BreathingStep[] }
> = {
  box: {
    name: 'Respiração 4-4-4-4',
    steps: [
      { label: 'Inspire', seconds: 4 },
      { label: 'Segure', seconds: 4 },
      { label: 'Expire', seconds: 4 },
      { label: 'Pausa', seconds: 4 },
    ],
  },
  '478': {
    name: 'Relaxamento 4-7-8',
    steps: [
      { label: 'Inspire', seconds: 4 },
      { label: 'Segure', seconds: 7 },
      { label: 'Expire', seconds: 8 },
    ],
  },
};

export function BreathingCard() {
  const [mode, setMode] = useState<BreathingMode>('box');
  const [active, setActive] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef<number | null>(null);

  const pattern = BREATHING_PATTERNS[mode];
  const cycleSeconds = pattern.steps.reduce((sum, step) => sum + step.seconds, 0);

  useEffect(() => {
    if (!active) return;

    const tick = () => {
      if (startedAtRef.current !== null) {
        setElapsedMs(Math.max(0, Date.now() - startedAtRef.current));
      }
    };
    const id = window.setInterval(tick, 100);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active]);

  const handleToggle = () => {
    if (active) {
      startedAtRef.current = null;
      setActive(false);
      setElapsedMs(0);
      return;
    }
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setActive(true);
  };

  // Compute current step deterministically from Date.now() elapsed time
  const posInCycleSec = (elapsedMs / 1000) % cycleSeconds;
  let acc = 0;
  let currentStep = pattern.steps[0];
  let stepProgressMs = 0;
  for (const step of pattern.steps) {
    if (posInCycleSec < acc + step.seconds) {
      currentStep = step;
      stepProgressMs = (posInCycleSec - acc) * 1000;
      break;
    }
    acc += step.seconds;
  }
  const remainingSec = Math.max(
    1,
    Math.ceil(currentStep.seconds - stepProgressMs / 1000)
  );
  const completedCycles = Math.floor(elapsedMs / 1000 / cycleSeconds);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.personal.iconPill}`}
          >
            <Wind className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Respiração Guiada</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pausa rápida para foco e redução de estresse (local, sem dados salvos).
            </p>
          </div>
        </div>

        <div className="flex gap-1.5" role="group" aria-label="Padrão de respiração">
          {(['box', '478'] as const).map((key) => (
            <button
              key={key}
              type="button"
              disabled={active}
              onClick={() => setMode(key)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                mode === key
                  ? 'bg-rose-600 text-white dark:bg-rose-500'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {key === 'box' ? '4-4-4-4' : '4-7-8'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col items-center gap-3">
        <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {active ? `${currentStep.label} — ${remainingSec}s` : pattern.name}
        </p>

        <div className="w-full max-w-sm">
          <ProgressBar
            completed={active ? Math.round(stepProgressMs) : 0}
            total={currentStep.seconds * 1000}
            label="Progresso da fase de respiração"
            barClassName={MODULE_THEMES.personal.progressBar}
          />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggle}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
              active
                ? 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                : 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400'
            }`}
          >
            {active ? (
              <>
                <Square className="h-3.5 w-3.5" strokeWidth={1.75} />
                Parar
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                Iniciar respiração
              </>
            )}
          </button>
          {active && (
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              Ciclos: {completedCycles}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
