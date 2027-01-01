import { useId, useMemo, useState } from 'react';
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
    glowClass: string;
    badgeIconClass: string;
    barClass: string;
    orbCore: string;
    orbMid: string;
    orbGlow: string;
    ridgeBack: string;
    ridgeFront: string;
    Icon: typeof Sun;
  }
> = {
  morning: {
    label: 'Manhã em curso',
    subtitle: 'Comece pelos hábitos essenciais enquanto a energia está alta.',
    surfaceClass:
      'border-amber-200/80 bg-gradient-to-br from-amber-50 via-orange-50/60 to-amber-100/40 dark:border-amber-500/20 dark:from-[#17120d] dark:via-[#1e150d] dark:to-[#121622]',
    glowClass:
      'bg-[radial-gradient(ellipse_at_58%_30%,rgba(251,191,36,0.28),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_58%_30%,rgba(245,158,11,0.22),transparent_60%)]',
    badgeIconClass: 'text-amber-600 dark:text-amber-400',
    barClass:
      'bg-gradient-to-r from-amber-500 to-orange-500 dark:from-amber-400 dark:to-orange-400',
    orbCore: '#fef3c7',
    orbMid: '#fbbf24',
    orbGlow: '#f59e0b',
    ridgeBack: '#d97706',
    ridgeFront: '#b45309',
    Icon: Sunrise,
  },
  afternoon: {
    label: 'Tarde produtiva',
    subtitle: 'Mantenha o ritmo com hidratação e blocos curtos de foco.',
    surfaceClass:
      'border-sky-200/80 bg-gradient-to-br from-sky-50 via-cyan-50/50 to-indigo-50/40 dark:border-sky-500/20 dark:from-[#0b1523] dark:via-[#0d1c2e] dark:to-[#0f172a]',
    glowClass:
      'bg-[radial-gradient(ellipse_at_58%_25%,rgba(56,189,248,0.28),transparent_58%)] dark:bg-[radial-gradient(ellipse_at_58%_25%,rgba(56,189,248,0.2),transparent_60%)]',
    badgeIconClass: 'text-sky-600 dark:text-sky-400',
    barClass:
      'bg-gradient-to-r from-sky-500 to-cyan-500 dark:from-sky-400 dark:to-cyan-300',
    orbCore: '#f0f9ff',
    orbMid: '#7dd3fc',
    orbGlow: '#0ea5e9',
    ridgeBack: '#0284c7',
    ridgeFront: '#0369a1',
    Icon: Sun,
  },
  sunset: {
    label: 'Pôr do sol',
    subtitle: 'Hora de encerrar pendências principais e desacelerar o passo.',
    surfaceClass:
      'border-rose-200/80 bg-gradient-to-br from-orange-50 via-rose-50/70 to-fuchsia-50/40 dark:border-rose-500/20 dark:from-[#1c1018] dark:via-[#26121b] dark:to-[#131424]',
    glowClass:
      'bg-[radial-gradient(ellipse_at_58%_68%,rgba(251,113,133,0.32),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_58%_68%,rgba(244,63,94,0.24),transparent_62%)]',
    badgeIconClass: 'text-rose-600 dark:text-rose-400',
    barClass:
      'bg-gradient-to-r from-orange-500 via-rose-500 to-pink-500 dark:from-orange-400 dark:via-rose-400 dark:to-pink-400',
    orbCore: '#ffedd5',
    orbMid: '#fb923c',
    orbGlow: '#e11d48',
    ridgeBack: '#be123c',
    ridgeFront: '#881337',
    Icon: Sunset,
  },
  night: {
    label: 'Fechamento da noite',
    subtitle: 'Revise o que avançou hoje e prepare uma boa noite de sono.',
    surfaceClass:
      'border-indigo-200/80 bg-gradient-to-br from-slate-100 via-indigo-50/70 to-violet-50/40 dark:border-indigo-500/25 dark:from-[#090d1e] dark:via-[#10142c] dark:to-[#151229]',
    glowClass:
      'bg-[radial-gradient(ellipse_at_58%_30%,rgba(129,140,248,0.24),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_58%_30%,rgba(99,102,241,0.22),transparent_62%)]',
    badgeIconClass: 'text-indigo-600 dark:text-indigo-400',
    barClass:
      'bg-gradient-to-r from-indigo-500 to-violet-500 dark:from-indigo-400 dark:to-violet-400',
    orbCore: '#eef2ff',
    orbMid: '#c7d2fe',
    orbGlow: '#6366f1',
    ridgeBack: '#4338ca',
    ridgeFront: '#312e81',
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
  const svgUid = useId().replace(/:/g, '');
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

  const orbGradId = `cp-orb-${svgUid}`;
  const haloGradId = `cp-halo-${svgUid}`;
  const moonMaskId = `cp-moon-${svgUid}`;
  const ridgeGradId = `cp-ridge-${svgUid}`;

  const orbCx = period === 'morning' ? 210 : period === 'afternoon' ? 220 : 215;
  const orbCy = period === 'sunset' ? 86 : period === 'morning' ? 58 : 44;
  const orbR = period === 'sunset' ? 22 : 18;

  return (
    <section
      ref={ref}
      aria-label="Cenário e progresso do dia"
      className={`relative overflow-hidden rounded-2xl border p-4 shadow-xs transition-colors duration-300 sm:px-5 sm:py-4.5 ${meta.surfaceClass} ${
        active ? '' : 'cp-scene-paused'
      }`}
    >
      {/* Atmospheric sky radial glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${meta.glowClass}`}
      />

      {/* Aspect-ratio-preserving celestial illustration positioned in the open sky between copy and progress */}
      <svg
        aria-hidden="true"
        viewBox="0 0 420 140"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute top-0 right-0 h-32 w-64 opacity-90 sm:inset-y-0 sm:right-64 sm:h-full sm:w-[340px] lg:w-[400px] dark:opacity-95"
      >
        <defs>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={meta.orbGlow} stopOpacity="0.42" />
            <stop offset="55%" stopColor={meta.orbGlow} stopOpacity="0.12" />
            <stop offset="100%" stopColor={meta.orbGlow} stopOpacity="0" />
          </radialGradient>

          <radialGradient id={orbGradId} cx="35%" cy="32%" r="70%">
            <stop offset="0%" stopColor={meta.orbCore} stopOpacity="1" />
            <stop offset="55%" stopColor={meta.orbMid} stopOpacity="0.95" />
            <stop offset="100%" stopColor={meta.orbGlow} stopOpacity="0.88" />
          </radialGradient>

          <linearGradient id={ridgeGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={meta.ridgeBack} stopOpacity="0.22" />
            <stop offset="100%" stopColor={meta.ridgeFront} stopOpacity="0.06" />
          </linearGradient>

          <mask id={moonMaskId}>
            <rect x="0" y="0" width="420" height="140" fill="white" />
            <circle cx="226" cy="40" r="16.5" fill="black" />
          </mask>
        </defs>

        {period === 'night' ? (
          <g>
            {/* Delicate starfield */}
            <circle cx="118" cy="28" r="1" fill="#c7d2fe" opacity="0.55" />
            <circle cx="148" cy="52" r="0.9" fill="#e0e7ff" opacity="0.45" />
            <circle cx="172" cy="22" r="1.2" fill="#e0e7ff" opacity="0.7" />
            <circle cx="262" cy="26" r="1" fill="#c7d2fe" opacity="0.6" />
            <circle cx="294" cy="44" r="1.3" fill="#e0e7ff" opacity="0.65" />
            <circle cx="326" cy="24" r="0.9" fill="#c7d2fe" opacity="0.5" />
            <circle cx="352" cy="58" r="1" fill="#e0e7ff" opacity="0.45" />
            <circle cx="276" cy="68" r="0.8" fill="#a5b4fc" opacity="0.4" />
            {/* 4-point subtle sparkle */}
            <path
              d="M164 36 L165.2 39.8 L169 41 L165.2 42.2 L164 46 L162.8 42.2 L159 41 L162.8 39.8 Z"
              fill="#e0e7ff"
              opacity="0.75"
            />
            <path
              d="M308 30 L308.8 32.6 L311.4 33.4 L308.8 34.2 L308 36.8 L307.2 34.2 L304.6 33.4 L307.2 32.6 Z"
              fill="#c7d2fe"
              opacity="0.65"
            />

            {/* Lunar atmospheric halo + crisp crescent moon */}
            <g className="cp-gentle-float">
              <circle cx="216" cy="46" r="48" fill={`url(#${haloGradId})`} />
              <circle
                cx="216"
                cy="46"
                r="18"
                fill={`url(#${orbGradId})`}
                mask={`url(#${moonMaskId})`}
              />
            </g>
          </g>
        ) : (
          <g>
            {/* Atmospheric solar aura + crisp sun orb */}
            <g className="cp-gentle-float">
              <circle cx={orbCx} cy={orbCy} r="58" fill={`url(#${haloGradId})`} />
              <circle
                cx={orbCx}
                cy={orbCy}
                r={orbR + 7}
                fill={meta.orbGlow}
                opacity="0.14"
              />
              <circle cx={orbCx} cy={orbCy} r={orbR} fill={`url(#${orbGradId})`} />
            </g>

            {/* Subtle translucent cloud wisps in morning/afternoon */}
            {period !== 'sunset' && (
              <g opacity="0.16" fill="#ffffff">
                <rect x="172" y="54" width="44" height="6" rx="3" />
                <rect x="184" y="49" width="24" height="6" rx="3" />
                <rect x="304" y="34" width="52" height="5" rx="2.5" />
                <rect x="318" y="30" width="26" height="5" rx="2.5" />
              </g>
            )}

            {/* Warm horizon shimmer lines on sunset */}
            {period === 'sunset' && (
              <g opacity="0.32" stroke="#fed7aa" strokeLinecap="round">
                <line x1="175" y1="108" x2="255" y2="108" strokeWidth="1.5" />
                <line x1="191" y1="115" x2="239" y2="115" strokeWidth="1.2" />
                <line x1="203" y1="122" x2="227" y2="122" strokeWidth="1" />
              </g>
            )}
          </g>
        )}

        {/* Layered atmospheric horizon ridges */}
        <path
          d="M70 140 C 135 104, 210 118, 285 98 C 340 84, 385 96, 420 88 L 420 140 Z"
          fill={`url(#${ridgeGradId})`}
        />
        <path
          d="M120 140 C 185 118, 255 126, 325 110 C 368 100, 398 108, 420 104 L 420 140 Z"
          fill={meta.ridgeFront}
          opacity="0.16"
        />
      </svg>

      <div className="relative flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/70 bg-white/80 px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow-2xs backdrop-blur-xs dark:border-white/10 dark:bg-slate-900/75 dark:text-slate-100">
              <PeriodIcon
                className={`h-3.5 w-3.5 ${meta.badgeIconClass}`}
                strokeWidth={2}
                aria-hidden="true"
              />
              {meta.label}
            </span>
            {weightedPct >= 75 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/75 dark:text-emerald-300">
                <Flame className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                Ritmo forte
              </span>
            )}
          </div>

          <p className="max-w-xl text-sm font-medium text-slate-800 dark:text-slate-100">
            {progressCopy}
          </p>

          {/* Seletor de período em segmented pill */}
          <div
            role="group"
            aria-label="Cenário do período do dia"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-full border border-slate-200/80 bg-white/65 p-0.5 backdrop-blur-xs dark:border-white/10 dark:bg-slate-950/55"
          >
            {SCENE_OPTIONS.map((opt) => {
              const selected = selection === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectScene(opt.id)}
                  className={`min-h-7 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all duration-150 ${
                    selected
                      ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cartão translúcido de progresso (sempre legível sobre o cenário) */}
        <div className="w-full shrink-0 rounded-xl border border-white/70 bg-white/65 p-3 shadow-2xs backdrop-blur-md sm:w-60 dark:border-white/10 dark:bg-slate-950/55">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Progresso do dia
            </span>
            <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
              {weightedPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progresso geral do dia"
            aria-valuenow={weightedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/85 dark:bg-slate-800/90"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
              style={{ width: `${weightedPct}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">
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
