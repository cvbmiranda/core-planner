import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookHeart,
  CheckCircle2,
  Droplets,
  Globe,
  HeartPulse,
  Library,
  MapPin,
  Scale,
  ShoppingCart,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import type {
  AccentColor,
  BodyFrameType,
  BodyGoalType,
  OnboardingFocus,
  SpiritualityTradition,
  UserPreferences,
} from '@core-planner/shared-types';
import { BrandMark } from '../../shared/components/BrandMark';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { ThemeToggle } from '../../shared/components/ThemeToggle';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { THEME_PRESETS, useTheme } from '../../shared/hooks/useTheme';
import { COMMON_TIMEZONES, getLocalTodayKey } from '../../shared/utils/date';
import { updateSpiritualitySettingsApi } from '../lifestyle/lifestyle.api';
import {
  createBodyMetricLogApi,
  upsertBodyProfileApi,
  upsertWaterLogApi,
} from '../wellness/wellness.api';
import { updateMyPreferencesApi } from './onboarding.api';
import { AppSelect } from '../../shared/components/AppSelect';

const MODULE_CARDS: Array<{
  id: OnboardingFocus;
  label: string;
  hint: string;
  icon: typeof CheckCircle2;
}> = [
  {
    id: 'habits',
    label: 'Hábitos & Estudos',
    hint: 'Checklist diário, consistência, Pomodoro e objetivos de estudo',
    icon: CheckCircle2,
  },
  {
    id: 'finances',
    label: 'Finanças',
    hint: 'Fluxo de caixa, metas, extrato CSV/OFX e Cofre com PIN',
    icon: Wallet,
  },
  {
    id: 'meals',
    label: 'Saúde & Corpo',
    hint: 'Cardápio PDF, água, sono, treinos com fotos, suplementos e evolução',
    icon: HeartPulse,
  },
  {
    id: 'shopping',
    label: 'Compras',
    hint: 'Listas de mercado por categoria e compras recorrentes',
    icon: ShoppingCart,
  },
  {
    id: 'reading',
    label: 'Mídia & Lazer',
    hint: 'Livros, filmes, séries e jogos com capas automáticas',
    icon: Library,
  },
  {
    id: 'personal',
    label: 'Pessoal & Idiomas',
    hint: 'Tradutor com flashcards, devocional diário, notas e respiração',
    icon: Sparkles,
  },
];

const SPIRITUALITY_OPTIONS: Array<{
  value: SpiritualityTradition | 'none';
  label: string;
  hint: string;
}> = [
  {
    value: 'none',
    label: 'Prefiro não configurar agora',
    hint: 'Você pode ativar depois em Pessoal',
  },
  { value: 'christian', label: 'Cristianismo', hint: 'Versículos bíblicos e devocional' },
  { value: 'spiritist', label: 'Espiritismo', hint: 'Mensagens edificantes e prece' },
  { value: 'stoic', label: 'Estoicismo', hint: 'Marco Aurélio, Sêneca e clareza' },
  { value: 'buddhist', label: 'Budismo', hint: 'Atenção plena e serenidade' },
  { value: 'islamic', label: 'Islamismo', hint: 'Versículos do Alcorão e gratidão' },
  { value: 'jewish', label: 'Judaísmo', hint: 'Salmos, Pirkei Avot e sabedoria' },
  {
    value: 'universal',
    label: 'Reflexão Universal',
    hint: 'Mensagens humanas sem vínculo religioso',
  },
];

const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; dot: string }> = [
  { id: 'indigo', label: 'Índigo', dot: 'bg-indigo-500' },
  { id: 'emerald', label: 'Esmeralda', dot: 'bg-emerald-500' },
  { id: 'sky', label: 'Azul', dot: 'bg-sky-500' },
  { id: 'amber', label: 'Âmbar', dot: 'bg-amber-500' },
  { id: 'violet', label: 'Violeta', dot: 'bg-violet-500' },
  { id: 'rose', label: 'Rosa', dot: 'bg-rose-500' },
];

const GOAL_SUGGESTIONS = [
  'Manter rotina de hábitos e treinos por 30 dias',
  'Organizar minhas finanças e construir reserva',
  'Estudar 1h por dia e evoluir no meu idioma',
  'Melhorar sono, hidratação e evolução corporal',
];

const TOTAL_STEPS = 5;

interface OnboardingFlowProps {
  token: string;
  initialPreferences: UserPreferences | null;
  onSkip: () => void;
  onComplete: (preferences: UserPreferences) => void;
}

export function OnboardingFlow({
  token,
  initialPreferences,
  onSkip,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<number>(1);
  const [selectedModules, setSelectedModules] = useState<OnboardingFocus[]>(() => {
    if (initialPreferences?.visible_modules?.length) {
      return initialPreferences.visible_modules;
    }
    return ['habits', 'finances', 'meals', 'shopping', 'reading', 'personal'];
  });

  // Step 2: Body & Health (optional)
  const [heightCm, setHeightCm] = useState('');
  const [currentWeight, setCurrentWeight] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [bodyGoal, setBodyGoal] = useState<BodyGoalType>('maintain');
  const [bodyFrame, setBodyFrame] = useState<BodyFrameType>('neutral');

  // Step 3: Spirituality
  const [tradition, setTradition] = useState<SpiritualityTradition | 'none'>('none');

  // Step 4: Style, City & Timezone
  const [accentColor, setAccentColor] = useState<AccentColor>(
    initialPreferences?.accent_color ?? 'indigo'
  );
  const [weatherCity, setWeatherCity] = useState(() => {
    try {
      return localStorage.getItem('core-planner:weather-city') || '';
    } catch {
      return '';
    }
  });
  const [timezone, setTimezone] = useState<string>(
    initialPreferences?.timezone ?? 'America/Sao_Paulo'
  );

  // Step 5: Main Goal
  const { preset: themePreset, setPreset: setThemePreset } = useTheme();
  const [goal, setGoal] = useState<string>(initialPreferences?.onboarding_goal ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryFocus: OnboardingFocus = selectedModules[0] ?? 'habits';

  const parsedHeight = heightCm.trim() ? Number(heightCm) : null;
  const parsedWeight = currentWeight.trim()
    ? Number(currentWeight.replace(',', '.'))
    : null;
  const parsedTarget = targetWeight.trim()
    ? Number(targetWeight.replace(',', '.'))
    : null;
  const liveBmi =
    parsedHeight && parsedWeight && parsedHeight >= 80 && parsedWeight >= 25
      ? Math.round((parsedWeight / Math.pow(parsedHeight / 100, 2)) * 10) / 10
      : null;
  const suggestedWaterMl =
    parsedWeight && parsedWeight >= 25 ? Math.round((parsedWeight * 35) / 50) * 50 : null;

  const toggleModule = (id: OnboardingFocus) => {
    setSelectedModules((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleFinish = async () => {
    setSaving(true);
    setError(null);
    try {
      if (weatherCity.trim()) {
        try {
          localStorage.setItem('core-planner:weather-city', weatherCity.trim());
        } catch {
          // ignore storage errors
        }
      }

      const todayKey = getLocalTodayKey();
      const sideEffects: Array<Promise<unknown>> = [];

      if (
        (parsedHeight && parsedHeight >= 80 && parsedHeight <= 250) ||
        (parsedTarget && parsedTarget >= 25 && parsedTarget <= 350)
      ) {
        sideEffects.push(
          upsertBodyProfileApi(token, {
            height_cm:
              parsedHeight && parsedHeight >= 80 && parsedHeight <= 250
                ? Math.round(parsedHeight)
                : null,
            target_weight_kg:
              parsedTarget && parsedTarget >= 25 && parsedTarget <= 350
                ? parsedTarget
                : null,
            goal_type: bodyGoal,
            body_frame: bodyFrame,
          }).catch(() => undefined)
        );
      }

      if (parsedWeight && parsedWeight >= 25 && parsedWeight <= 350) {
        sideEffects.push(
          createBodyMetricLogApi(token, {
            recorded_date: todayKey,
            weight_kg: parsedWeight,
            notes: 'Registro inicial do perfil',
          }).catch(() => undefined)
        );
        if (suggestedWaterMl && suggestedWaterMl >= 1000) {
          sideEffects.push(
            upsertWaterLogApi(token, todayKey, {
              water_ml: 0,
              water_goal_ml: suggestedWaterMl,
            }).catch(() => undefined)
          );
        }
      }

      if (tradition !== 'none') {
        sideEffects.push(
          updateSpiritualitySettingsApi(token, {
            tradition,
            focus_theme: 'Paz & Serenidade',
          }).catch(() => undefined)
        );
      }

      const [updated] = await Promise.all([
        updateMyPreferencesApi(token, {
          timezone,
          accent_color: accentColor,
          visible_modules: selectedModules,
          onboarding_focus: primaryFocus,
          onboarding_focuses: selectedModules,
          onboarding_goal: goal.trim() || null,
          onboarding_completed: true,
        }),
        ...sideEffects,
      ]);

      onComplete(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível salvar suas preferências.'
      );
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mb-4 flex w-full max-w-2xl items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BrandMark className="h-7 w-7 shrink-0" />
          <span className="text-base font-bold tracking-tight">Core Planner</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            onClick={onSkip}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            Pular agora
          </button>
        </div>
      </div>

      <div className="w-full max-w-2xl rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-7 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/40">
        <ProgressBar
          completed={step}
          total={TOTAL_STEPS}
          label={`Entrevista de perfil · Passo ${step} de ${TOTAL_STEPS}`}
          barClassName={MODULE_THEMES[primaryFocus].progressBar}
        />

        {/* STEP 1: Modules in Planner */}
        {step === 1 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                O que você quer no seu Planner?
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Ative apenas os módulos que fazem sentido para sua rotina. Você pode
                alterar quando quiser em Conta.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MODULE_CARDS.map((mod) => {
                const Icon = mod.icon;
                const active = selectedModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => toggleModule(mod.id)}
                    className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30 dark:border-indigo-500 dark:bg-indigo-950/35'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES[mod.id].iconPill}`}
                    >
                      <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {mod.label}
                        </span>
                        {active && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        {mod.hint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: Body & Health */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
                <Scale className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Seu corpo e metas de saúde
                </h1>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Opcional — usamos para montar sua silhueta de evolução, IMC e sugerir
                  sua meta diária de água.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Altura (cm)
                </label>
                <input
                  type="number"
                  min={80}
                  max={250}
                  value={heightCm}
                  onChange={(e) => setHeightCm(e.target.value)}
                  placeholder="Ex.: 178"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Peso atual (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={350}
                  value={currentWeight}
                  onChange={(e) => setCurrentWeight(e.target.value)}
                  placeholder="Ex.: 78.5"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Peso meta (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={350}
                  value={targetWeight}
                  onChange={(e) => setTargetWeight(e.target.value)}
                  placeholder="Ex.: 74.0"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            {(liveBmi !== null || suggestedWaterMl !== null) && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-orange-200/70 bg-orange-50/60 px-3.5 py-2.5 text-xs dark:border-orange-900/50 dark:bg-orange-950/25">
                {liveBmi !== null && (
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    IMC estimado: {String(liveBmi).replace('.', ',')}
                  </span>
                )}
                {suggestedWaterMl !== null && (
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
                    <Droplets className="h-3.5 w-3.5" />
                    Meta de água sugerida: {suggestedWaterMl} ml/dia
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Objetivo corporal
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['lose', 'Perder'],
                      ['maintain', 'Manter'],
                      ['gain', 'Ganhar'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBodyGoal(val)}
                      className={`rounded-xl border py-2 text-xs font-semibold ${
                        bodyGoal === val
                          ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Silhueta de referência
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['masculine', 'Masculina'],
                      ['feminine', 'Feminina'],
                      ['neutral', 'Neutra'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBodyFrame(val)}
                      className={`rounded-xl border py-2 text-xs font-semibold ${
                        bodyFrame === val
                          ? 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Spirituality / Belief */}
        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                <BookHeart className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Crença ou filosofia de vida
                </h1>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Se escolher um caminho, seu espaço de Devocional já começa configurado
                  com mensagens diárias sob medida.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SPIRITUALITY_OPTIONS.map((opt) => {
                const active = tradition === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTradition(opt.value)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-950/35'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {opt.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 4: Style, City & Timezone */}
        {step === 4 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">
                Clima, estilo e fuso horário
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Personalize a cor principal, a cidade do clima no Início e seu fuso.
              </p>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tema da interface
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {THEME_PRESETS.map((opt) => {
                  const selected = themePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setThemePreset(opt.id)}
                      className={`flex min-h-11 flex-col items-start justify-center gap-1 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-1" aria-hidden="true">
                        {opt.swatches.map((hex, i) => (
                          <span
                            key={`${opt.id}-${i}`}
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cor de destaque
              </p>
              <div className="flex flex-wrap gap-2">
                {ACCENT_OPTIONS.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccentColor(acc.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                      accentColor === acc.id
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${acc.dot}`} />
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                  Sua cidade (para o clima)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={weatherCity}
                  onChange={(e) => setWeatherCity(e.target.value)}
                  placeholder="Ex.: São Paulo, Curitiba..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Globe className="h-3.5 w-3.5 text-indigo-500" />
                  Fuso horário
                </label>
                <AppSelect
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: Main Goal & Summary */}
        {step === 5 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Target className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight">
                  Qual é sua principal meta nos próximos 30 dias?
                </h1>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Escreva ou escolha uma sugestão abaixo e finalize seu perfil.
                </p>
              </div>
            </div>

            <input
              type="text"
              maxLength={200}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Ex.: Treinar 4x por semana e economizar R$ 500/mês"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="flex flex-wrap gap-1.5">
              {GOAL_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setGoal(s)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/50">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                Resumo do seu Core Planner
              </p>
              <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                <li>
                  • Módulos ativos: <strong>{selectedModules.length} selecionados</strong>
                </li>
                {parsedWeight && (
                  <li>
                    • Perfil corporal:{' '}
                    <strong>
                      {parsedWeight} kg
                      {parsedHeight ? ` · ${parsedHeight} cm` : ''}
                      {liveBmi ? ` (IMC ${liveBmi})` : ''}
                    </strong>
                  </li>
                )}
                {tradition !== 'none' && (
                  <li>
                    • Devocional configurado:{' '}
                    <strong>
                      {SPIRITUALITY_OPTIONS.find((t) => t.value === tradition)?.label}
                    </strong>
                  </li>
                )}
                {weatherCity.trim() && (
                  <li>
                    • Clima configurado: <strong>{weatherCity.trim()}</strong>
                  </li>
                )}
              </ul>
            </div>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {/* Footer Navigation */}
        <div className="mt-6 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {step > 1 ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
              Voltar
            </button>
          ) : (
            <span />
          )}

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <span>Continuar</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 px-6 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-600/20 hover:from-indigo-500 hover:to-emerald-500 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
              {saving ? 'Montando...' : 'Montar meu planner'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
