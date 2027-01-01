import { Minus, Plus } from 'lucide-react';
import { useInViewActive } from '../../shared/hooks/useInViewActive';

interface InteractiveWaterCupProps {
  waterMl: number;
  waterGoalMl: number;
  busy?: boolean;
  onAdd: (deltaMl: number) => void;
  onSubtract: (deltaMl: number) => void;
}

export function InteractiveWaterCup({
  waterMl,
  waterGoalMl,
  busy = false,
  onAdd,
  onSubtract,
}: InteractiveWaterCupProps) {
  const { ref, active } = useInViewActive<HTMLDivElement>();
  const pct =
    waterGoalMl > 0 ? Math.min(100, Math.round((waterMl / waterGoalMl) * 100)) : 0;
  // Glass interior spans y=16..92 (height 76)
  const fillHeight = Math.round((pct / 100) * 76);
  const fillY = 92 - fillHeight;

  return (
    <div
      ref={ref}
      className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sky-200/80 bg-sky-50/50 p-3.5 dark:border-sky-900/50 dark:bg-sky-950/20 ${
        active ? '' : 'cp-scene-paused'
      }`}
    >
      <div className="flex items-center gap-3.5">
        <svg
          viewBox="0 0 72 104"
          className="h-20 w-14 shrink-0"
          role="img"
          aria-label={`Copo de água com ${pct}% da meta diária preenchida`}
        >
          <defs>
            <clipPath id="cp-water-glass-clip">
              <path d="M12 14 L60 14 L53 94 Q52 98 48 98 L24 98 Q20 98 19 94 Z" />
            </clipPath>
          </defs>

          {/* Liquid fill clipped inside the glass */}
          <g clipPath="url(#cp-water-glass-clip)">
            <rect
              x="8"
              y={fillY}
              width="56"
              height={fillHeight + 10}
              className="fill-sky-400/85 transition-all duration-300 dark:fill-sky-500/80"
            />
            {fillHeight > 4 && (
              <ellipse
                cx="36"
                cy={fillY}
                rx="24"
                ry="3"
                className="fill-sky-300/90 dark:fill-sky-300/70"
              />
            )}
          </g>

          {/* Glass outline */}
          <path
            d="M12 14 L60 14 L53 94 Q52 98 48 98 L24 98 Q20 98 19 94 Z"
            fill="none"
            strokeWidth="3"
            className="stroke-sky-600/80 dark:stroke-sky-400/80"
          />
          <ellipse
            cx="36"
            cy="14"
            rx="24"
            ry="3.5"
            fill="none"
            strokeWidth="2.5"
            className="stroke-sky-500/60 dark:stroke-sky-400/60"
          />
        </svg>

        <div className="min-w-0">
          <p className="text-xs font-semibold text-sky-900 dark:text-sky-200">
            Copo interativo
          </p>
          <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            {waterMl} ml{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              / {waterGoalMl} ml
            </span>
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {pct >= 100
              ? 'Meta diária concluída.'
              : `Faltam ${Math.max(0, waterGoalMl - waterMl)} ml para a meta.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy || waterMl <= 0}
          onClick={() => onSubtract(250)}
          aria-label="Remover 250 ml de água"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          250 ml
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onAdd(250)}
          aria-label="Adicionar 250 ml de água"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl bg-sky-600 px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          250 ml
        </button>
      </div>
    </div>
  );
}
