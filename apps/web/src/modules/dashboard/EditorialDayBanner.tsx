import { useMemo } from 'react';
import { Flame, MoonStar, Sun, Sunrise, Sunset } from 'lucide-react';
import { getActiveTimeZone } from '../../shared/utils/date';

type DayPeriod = 'dawn' | 'morning' | 'afternoon' | 'night';

interface EditorialDayBannerProps {
  habitsTotal: number;
  habitsDone: number;
  habitsPaused: number;
  waterMl: number;
  waterGoalMl: number;
  mealsCount: number;
  focusMinutes: number;
}

function resolveDayPeriod(timeZone: string): DayPeriod {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone,
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
    if (hour >= 0 && hour < 5) return 'dawn';
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return 'night';
  } catch {
    const hour = new Date().getHours();
    if (hour >= 0 && hour < 5) return 'dawn';
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 18) return 'afternoon';
    return 'night';
  }
}

const PERIOD_META: Record<
  DayPeriod,
  {
    label: string;
    subtitle: string;
    surfaceClass: string;
    barClass: string;
    accentColor: string;
    Icon: typeof Sun;
  }
> = {
  dawn: {
    label: 'Madrugada tranquila',
    subtitle: 'Ritmo calmo para planejar o dia ou descansar sem pressa.',
    surfaceClass:
      'border-indigo-200/80 bg-gradient-to-r from-slate-100 via-indigo-50/70 to-slate-100 dark:border-indigo-900/50 dark:from-slate-900 dark:via-indigo-950/60 dark:to-slate-900',
    barClass: 'bg-indigo-600 dark:bg-indigo-400',
    accentColor: '#6366f1',
    Icon: MoonStar,
  },
  morning: {
    label: 'Manhã em curso',
    subtitle: 'Comece pelos hábitos essenciais enquanto a energia está alta.',
    surfaceClass:
      'border-amber-200/80 bg-gradient-to-r from-amber-50/80 via-orange-50/50 to-white dark:border-amber-900/40 dark:from-slate-900 dark:via-amber-950/35 dark:to-slate-900',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    accentColor: '#d97706',
    Icon: Sunrise,
  },
  afternoon: {
    label: 'Tarde produtiva',
    subtitle: 'Mantenha o ritmo com hidratação e blocos curtos de foco.',
    surfaceClass:
      'border-sky-200/80 bg-gradient-to-r from-sky-50/80 via-indigo-50/40 to-white dark:border-sky-900/40 dark:from-slate-900 dark:via-sky-950/35 dark:to-slate-900',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    accentColor: '#0284c7',
    Icon: Sun,
  },
  night: {
    label: 'Fechamento da noite',
    subtitle: 'Revise o que avançou hoje e desacelere para uma boa noite de sono.',
    surfaceClass:
      'border-violet-200/80 bg-gradient-to-r from-slate-100 via-violet-50/60 to-white dark:border-violet-900/50 dark:from-slate-900 dark:via-violet-950/45 dark:to-slate-900',
    barClass: 'bg-violet-600 dark:bg-violet-400',
    accentColor: '#7c3aed',
    Icon: Sunset,
  },
};

export function EditorialDayBanner({
  habitsTotal,
  habitsDone,
  habitsPaused,
  waterMl,
  waterGoalMl,
  mealsCount,
  focusMinutes,
}: EditorialDayBannerProps) {
  const activeTimeZone = getActiveTimeZone();
  const period = useMemo(() => resolveDayPeriod(activeTimeZone), [activeTimeZone]);
  const meta = PERIOD_META[period];
  const PeriodIcon = meta.Icon;

  const activeHabitsCount = Math.max(0, habitsTotal - habitsPaused);
  const habitRatio =
    activeHabitsCount > 0 ? Math.min(1, habitsDone / activeHabitsCount) : 1;
  const waterRatio = waterGoalMl > 0 ? Math.min(1, waterMl / waterGoalMl) : 0;
  const mealsRatio = Math.min(1, mealsCount / 4);
  const focusRatio = Math.min(1, focusMinutes / 25);

  const weightedPct = Math.round(
    (habitRatio * 0.45 + waterRatio * 0.25 + mealsRatio * 0.15 + focusRatio * 0.15) * 100
  );

  const progressCopy =
    weightedPct >= 85
      ? 'Dia praticamente fechado — consistência em alta.'
      : weightedPct >= 50
        ? 'Bom avanço hoje. Falta pouco para completar sua meta.'
        : meta.subtitle;

  return (
    <section
      aria-label="Cenário e progresso do dia"
      className={`relative overflow-hidden rounded-2xl border p-4 shadow-xs sm:px-5 sm:py-4 ${meta.surfaceClass}`}
    >
      {/* Lightweight decorative editorial horizon (zero external requests) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 96"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 h-full w-48 opacity-20 sm:w-64 dark:opacity-15"
      >
        <circle cx="248" cy="34" r="24" fill={meta.accentColor} />
        <path
          d="M0 96 Q 80 56 165 74 T 320 58 L 320 96 Z"
          fill={meta.accentColor}
          opacity="0.45"
        />
      </svg>

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-2xs dark:bg-slate-900/80 dark:text-slate-100">
              <PeriodIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {meta.label}
            </span>
            {weightedPct >= 75 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                Ritmo forte
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {progressCopy}
          </p>
        </div>

        <div className="w-full shrink-0 sm:w-56">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Progresso do dia
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {weightedPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso geral do dia"
            aria-valuenow={weightedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/90 dark:bg-slate-800"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
              style={{ width: `${weightedPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
            <span>
              Hábitos: {habitsDone}/{activeHabitsCount}
              {habitsPaused > 0 ? ` (${habitsPaused} pausa)` : ''}
            </span>
            <span>Água: {Math.round(waterRatio * 100)}%</span>
            {focusMinutes > 0 && <span>Foco: {focusMinutes} min</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
