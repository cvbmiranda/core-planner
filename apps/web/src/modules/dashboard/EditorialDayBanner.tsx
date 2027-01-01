import { useMemo, useState } from 'react';
import { Flame, MoonStar, Sun, Sunrise, Sunset } from 'lucide-react';
import { useInViewActive } from '../../shared/hooks/useInViewActive';
import { getActiveTimeZone } from '../../shared/utils/date';

export type DayPeriod = 'morning' | 'afternoon' | 'sunset' | 'night';
export type DaySceneSelection = 'auto' | DayPeriod;

const SCENE_STORAGE_KEY = 'core-planner:day-scene-mode';

interface EditorialDayBannerProps {
  habitsTotal: number;
  habitsDone: number;
  habitsPaused: number;
  waterMl: number;
  waterGoalMl: number;
  mealsCount: number;
  focusMinutes: number;
}

function readStoredSceneSelection(): DaySceneSelection {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(SCENE_STORAGE_KEY);
    if (
      raw === 'morning' ||
      raw === 'afternoon' ||
      raw === 'sunset' ||
      raw === 'night' ||
      raw === 'auto'
    ) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

function resolveDayPeriod(timeZone: string): DayPeriod {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone,
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 20) return 'sunset';
    return 'night';
  } catch {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 20) return 'sunset';
    return 'night';
  }
}

const SCENE_OPTIONS: Array<{ id: DaySceneSelection; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'morning', label: 'Manhã' },
  { id: 'afternoon', label: 'Tarde' },
  { id: 'sunset', label: 'Pôr do sol' },
  { id: 'night', label: 'Noite' },
];

const PERIOD_META: Record<
  DayPeriod,
  {
    label: string;
    subtitle: string;
    surfaceClass: string;
    barClass: string;
    accentColor: string;
    secondaryColor: string;
    Icon: typeof Sun;
  }
> = {
  morning: {
    label: 'Manhã em curso',
    subtitle: 'Comece pelos hábitos essenciais enquanto a energia está alta.',
    surfaceClass:
      'border-amber-200/80 bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-white dark:border-amber-900/40 dark:from-slate-900 dark:via-amber-950/35 dark:to-slate-900',
    barClass: 'bg-amber-600 dark:bg-amber-400',
    accentColor: '#d97706',
    secondaryColor: '#f59e0b',
    Icon: Sunrise,
  },
  afternoon: {
    label: 'Tarde produtiva',
    subtitle: 'Mantenha o ritmo com hidratação e blocos curtos de foco.',
    surfaceClass:
      'border-sky-200/80 bg-gradient-to-r from-sky-50/90 via-indigo-50/40 to-white dark:border-sky-900/40 dark:from-slate-900 dark:via-sky-950/35 dark:to-slate-900',
    barClass: 'bg-sky-600 dark:bg-sky-400',
    accentColor: '#0284c7',
    secondaryColor: '#38bdf8',
    Icon: Sun,
  },
  sunset: {
    label: 'Pôr do sol',
    subtitle: 'Hora de encerrar pendências principais e desacelerar o passo.',
    surfaceClass:
      'border-rose-200/80 bg-gradient-to-r from-orange-50/90 via-rose-50/60 to-amber-50/40 dark:border-rose-900/40 dark:from-slate-900 dark:via-rose-950/40 dark:to-slate-900',
    barClass: 'bg-rose-600 dark:bg-rose-400',
    accentColor: '#e11d48',
    secondaryColor: '#fb923c',
    Icon: Sunset,
  },
  night: {
    label: 'Fechamento da noite',
    subtitle: 'Revise o que avançou hoje e prepare uma boa noite de sono.',
    surfaceClass:
      'border-indigo-200/80 bg-gradient-to-r from-slate-100 via-indigo-50/60 to-white dark:border-indigo-900/50 dark:from-slate-900 dark:via-indigo-950/50 dark:to-slate-900',
    barClass: 'bg-indigo-600 dark:bg-indigo-400',
    accentColor: '#6366f1',
    secondaryColor: '#a78bfa',
    Icon: MoonStar,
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
  const { ref, active } = useInViewActive<HTMLElement>();
  const activeTimeZone = getActiveTimeZone();
  const [selection, setSelection] = useState<DaySceneSelection>(readStoredSceneSelection);
  const autoPeriod = useMemo(() => resolveDayPeriod(activeTimeZone), [activeTimeZone]);
  const period: DayPeriod = selection === 'auto' ? autoPeriod : selection;
  const meta = PERIOD_META[period];
  const PeriodIcon = meta.Icon;

  const handleSelectScene = (next: DaySceneSelection) => {
    setSelection(next);
    try {
      window.localStorage.setItem(SCENE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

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
      ref={ref}
      aria-label="Cenário e progresso do dia"
      className={`relative overflow-hidden rounded-2xl border p-4 shadow-xs sm:px-5 sm:py-4 ${meta.surfaceClass} ${
        active ? '' : 'cp-scene-paused'
      }`}
    >
      {/* Lightweight decorative editorial horizon (zero external requests, paused off-screen) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 96"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 h-full w-48 opacity-20 sm:w-64 dark:opacity-20"
      >
        {period === 'night' ? (
          <>
            <circle cx="215" cy="22" r="2" fill={meta.secondaryColor} />
            <circle cx="268" cy="18" r="1.5" fill={meta.secondaryColor} />
            <circle cx="292" cy="34" r="2" fill={meta.secondaryColor} />
            <path
              className="cp-gentle-float"
              d="M250 22 A14 14 0 1 0 264 38 A11 11 0 1 1 250 22 Z"
              fill={meta.accentColor}
            />
          </>
        ) : (
          <circle
            className="cp-gentle-float"
            cx={period === 'morning' ? 225 : period === 'sunset' ? 255 : 248}
            cy={period === 'sunset' ? 54 : 30}
            r={period === 'sunset' ? 28 : 22}
            fill={meta.secondaryColor}
          />
        )}
        <path
          d="M0 96 Q 80 56 165 74 T 320 58 L 320 96 Z"
          fill={meta.accentColor}
          opacity="0.45"
        />
      </svg>

      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-2xs dark:bg-slate-900/85 dark:text-slate-100">
              <PeriodIcon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {meta.label}
            </span>
            {weightedPct >= 75 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                Ritmo forte
              </span>
            )}
          </div>

          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            {progressCopy}
          </p>

          {/* Seletor de período do cenário (Automático ou manual) */}
          <div
            role="group"
            aria-label="Cenário do período do dia"
            className="flex flex-wrap items-center gap-1"
          >
            {SCENE_OPTIONS.map((opt) => {
              const selected = selection === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectScene(opt.id)}
                  className={`min-h-8 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    selected
                      ? 'border-slate-800 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-100 dark:text-slate-950'
                      : 'border-slate-200/90 bg-white/75 text-slate-700 hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="w-full shrink-0 sm:w-56">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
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
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-xs tabular-nums text-slate-700 dark:text-slate-300">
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
