import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Square, Wind } from 'lucide-react';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

type BreathingMode = 'box' | '478' | 'coherent';
type StepPhase = 'inhale' | 'hold' | 'exhale' | 'rest';

interface BreathingStep {
  label: string;
  phase: StepPhase;
  seconds: number;
}

const BREATHING_PATTERNS: Record<
  BreathingMode,
  { name: string; shortLabel: string; benefit: string; steps: BreathingStep[] }
> = {
  box: {
    name: 'Respiração Quadrada (4-4-4-4)',
    shortLabel: '4-4-4-4',
    benefit: 'Foco e controle emocional rápido',
    steps: [
      { label: 'Inspire', phase: 'inhale', seconds: 4 },
      { label: 'Segure', phase: 'hold', seconds: 4 },
      { label: 'Expire', phase: 'exhale', seconds: 4 },
      { label: 'Pausa', phase: 'rest', seconds: 4 },
    ],
  },
  '478': {
    name: 'Relaxamento Profundo (4-7-8)',
    shortLabel: '4-7-8',
    benefit: 'Desacelerar ansiedade e preparar o sono',
    steps: [
      { label: 'Inspire', phase: 'inhale', seconds: 4 },
      { label: 'Segure', phase: 'hold', seconds: 7 },
      { label: 'Expire', phase: 'exhale', seconds: 8 },
    ],
  },
  coherent: {
    name: 'Coerência Cardíaca (5-5)',
    shortLabel: '5-5',
    benefit: 'Equilíbrio contínuo e clareza mental',
    steps: [
      { label: 'Inspire', phase: 'inhale', seconds: 5 },
      { label: 'Expire', phase: 'exhale', seconds: 5 },
    ],
  },
};

function formatElapsedClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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
      return;
    }
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setActive(true);
  };

  const handleReset = () => {
    startedAtRef.current = null;
    setActive(false);
    setElapsedMs(0);
  };

  // Compute current step deterministically from Date.now() elapsed time
  const posInCycleSec = (elapsedMs / 1000) % cycleSeconds;
  let acc = 0;
  let currentStepIndex = 0;
  let currentStep = pattern.steps[0];
  let stepProgressRatio = 0;

  for (let i = 0; i < pattern.steps.length; i += 1) {
    const step = pattern.steps[i];
    if (posInCycleSec < acc + step.seconds) {
      currentStepIndex = i;
      currentStep = step;
      stepProgressRatio = Math.min(1, Math.max(0, (posInCycleSec - acc) / step.seconds));
      break;
    }
    acc += step.seconds;
  }

  const remainingSec = Math.max(
    1,
    Math.ceil(currentStep.seconds * (1 - stepProgressRatio))
  );
  const completedCycles = Math.floor(elapsedMs / 1000 / cycleSeconds);

  // Visual breathing orb scale (0.68..1.0)
  let orbScale = 0.78;
  if (active) {
    if (currentStep.phase === 'inhale') {
      orbScale = 0.68 + 0.32 * stepProgressRatio;
    } else if (currentStep.phase === 'hold') {
      orbScale = 1.0;
    } else if (currentStep.phase === 'exhale') {
      orbScale = 1.0 - 0.32 * stepProgressRatio;
    } else {
      orbScale = 0.68;
    }
  }

  // SVG Ring geometry
  const ringR = 66;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - (active ? stepProgressRatio : 0));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.personal.iconPill}`}
          >
            <Wind className="h-4.5 w-4.5" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Respiração Guiada
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {pattern.benefit}
            </p>
          </div>
        </div>

        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Padrão de respiração"
        >
          {(['box', '478', 'coherent'] as const).map((key) => (
            <button
              key={key}
              type="button"
              disabled={active}
              onClick={() => {
                setMode(key);
                setElapsedMs(0);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                mode === key
                  ? 'bg-rose-600 text-white dark:bg-rose-500'
                  : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {BREATHING_PATTERNS[key].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-col items-center gap-5">
        {/* Animated Breathing Orb + SVG Progress Ring */}
        <div className="relative flex h-44 w-44 items-center justify-center">
          <svg
            className="h-full w-full -rotate-90"
            viewBox="0 0 156 156"
            aria-hidden="true"
          >
            <circle
              cx="78"
              cy="78"
              r={ringR}
              fill="none"
              strokeWidth="6"
              className="stroke-slate-100 dark:stroke-slate-800"
            />
            <circle
              cx="78"
              cy="78"
              r={ringR}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ringC}
              strokeDashoffset={ringOffset}
              className="stroke-rose-500 transition-[stroke-dashoffset] duration-100 dark:stroke-rose-400"
            />
          </svg>

          {/* Expanding / Contracting Inner Orb */}
          <div
            aria-hidden="true"
            style={{ transform: `scale(${orbScale.toFixed(3)})` }}
            className="pointer-events-none absolute h-28 w-28 rounded-full bg-gradient-to-br from-rose-500/20 to-amber-500/15 ring-1 ring-rose-500/25 transition-transform duration-150 motion-reduce:transition-none dark:from-rose-500/25 dark:to-rose-400/10"
          />

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              {active ? currentStep.label : 'Pronto'}
            </span>
            <span className="mt-0.5 text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
              {active ? `${remainingSec}s` : pattern.shortLabel}
            </span>
            {active && (
              <span className="mt-0.5 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                Ciclo {completedCycles + 1} · {formatElapsedClock(elapsedMs / 1000)}
              </span>
            )}
          </div>
        </div>

        {/* Phase pills */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {pattern.steps.map((step, idx) => {
            const isCurrent = active && idx === currentStepIndex;
            return (
              <span
                key={`${step.label}-${idx}`}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                  isCurrent
                    ? 'bg-rose-600 text-white dark:bg-rose-500'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {step.label} · {step.seconds}s
              </span>
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleToggle}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold transition-colors ${
              active
                ? 'border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                : 'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400'
            }`}
          >
            {active ? (
              <>
                <Square className="h-3.5 w-3.5" strokeWidth={2} />
                Pausar
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" strokeWidth={2} />
                {elapsedMs > 0 ? 'Continuar' : 'Iniciar respiração'}
              </>
            )}
          </button>

          {elapsedMs > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              Zerar
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
