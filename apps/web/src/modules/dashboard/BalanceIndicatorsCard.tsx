import { useState } from 'react';
import { Brain, Compass, Eye, EyeOff, HeartPulse } from 'lucide-react';

const STORAGE_KEY = 'core-planner:show-balance-indicators';

interface BalanceIndicatorsCardProps {
  waterMl: number;
  waterGoalMl: number;
  mealsCount: number;
  focusMinutesToday: number;
  hasActiveBook: boolean;
  habitsDone: number;
  habitsTotal: number;
  pendingUrgencies: number;
}

function readInitialVisibility(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function BalanceIndicatorsCard({
  waterMl,
  waterGoalMl,
  mealsCount,
  focusMinutesToday,
  hasActiveBook,
  habitsDone,
  habitsTotal,
  pendingUrgencies,
}: BalanceIndicatorsCardProps) {
  const [visible, setVisible] = useState<boolean>(readInitialVisibility);

  const toggleVisible = () => {
    setVisible((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  };

  if (!visible) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={toggleVisible}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          Mostrar equilíbrio (Corpo, Mente, Vida)
        </button>
      </div>
    );
  }

  const waterRatio = waterGoalMl > 0 ? Math.min(1, waterMl / waterGoalMl) : 0;
  const mealsRatio = Math.min(1, mealsCount / 4);
  const bodyPct = Math.round((waterRatio * 0.6 + mealsRatio * 0.4) * 100);

  const focusRatio = Math.min(1, focusMinutesToday / 25);
  const mindPct = Math.round((focusRatio * 0.7 + (hasActiveBook ? 0.3 : 0)) * 100);

  const habitsRatio = habitsTotal > 0 ? Math.min(1, habitsDone / habitsTotal) : 1;
  const urgencyBonus = pendingUrgencies === 0 ? 1 : 0.4;
  const lifePct = Math.round((habitsRatio * 0.75 + urgencyBonus * 0.25) * 100);

  const pillars = [
    {
      label: 'Corpo',
      pct: bodyPct,
      detail: `Água ${Math.round(waterRatio * 100)}% • ${mealsCount} refeições`,
      barClass: 'bg-orange-500 dark:bg-orange-400',
      iconClass: 'text-orange-600 dark:text-orange-400',
      Icon: HeartPulse,
    },
    {
      label: 'Mente',
      pct: mindPct,
      detail: `${focusMinutesToday} min foco • ${hasActiveBook ? 'leitura ativa' : 'sem livro ativo'}`,
      barClass: 'bg-violet-600 dark:bg-violet-400',
      iconClass: 'text-violet-600 dark:text-violet-400',
      Icon: Brain,
    },
    {
      label: 'Vida',
      pct: lifePct,
      detail: `${habitsDone}/${habitsTotal} hábitos • ${pendingUrgencies} pendências`,
      barClass: 'bg-emerald-600 dark:bg-emerald-400',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      Icon: Compass,
    },
  ];

  return (
    <section
      aria-label="Indicadores opcionais de equilíbrio Corpo, Mente e Vida"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Equilíbrio do dia
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Indicadores opcionais de Corpo, Mente e Vida — você pode ocultar quando
            quiser.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleVisible}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          Ocultar
        </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {pillars.map((p) => {
          const Icon = p.Icon;
          return (
            <div
              key={p.label}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <Icon className={`h-4 w-4 ${p.iconClass}`} strokeWidth={1.75} />
                  {p.label}
                </span>
                <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {p.pct}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${p.barClass}`}
                  style={{ width: `${p.pct}%` }}
                />
              </div>
              <p className="mt-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                {p.detail}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
