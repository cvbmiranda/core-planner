import { useState } from 'react';
import type { OnboardingFocus, UserPreferences } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { ThemeToggle } from '../../shared/components/ThemeToggle';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { COMMON_TIMEZONES } from '../../shared/utils/date';
import { updateMyPreferencesApi } from './onboarding.api';

const FOCUS_OPTIONS: { id: OnboardingFocus; label: string; hint: string }[] = [
  { id: 'habits', label: 'Hábitos', hint: 'Checklist diário, rotina e consistência' },
  { id: 'finances', label: 'Finanças', hint: 'Receitas, despesas, categorias e saldo' },
  { id: 'shopping', label: 'Compras', hint: 'Listas de mercado agrupadas por categoria' },
  { id: 'reading', label: 'Mídia & Lazer', hint: 'Livros, filmes, séries e jogos' },
  { id: 'meals', label: 'Saúde', hint: 'Cardápio, sono, hidratação e treinos' },
  { id: 'personal', label: 'Pessoal', hint: 'Motivações, afirmações e frase do dia' },
];

const GOAL_SUGGESTIONS = [
  'Manter minha rotina de hábitos por 30 dias',
  'Organizar meus gastos mensais por categoria',
  'Ler pelo menos 20 páginas por dia',
];

const TOTAL_STEPS = 4;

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
  const [focuses, setFocuses] = useState<OnboardingFocus[]>(() => {
    if (initialPreferences?.onboarding_focuses?.length) {
      return initialPreferences.onboarding_focuses;
    }
    return [initialPreferences?.onboarding_focus ?? 'habits'];
  });
  const [goal, setGoal] = useState<string>(initialPreferences?.onboarding_goal ?? '');
  const [timezone, setTimezone] = useState<string>(
    initialPreferences?.timezone ?? 'America/Sao_Paulo'
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryFocus: OnboardingFocus = focuses[0] ?? 'habits';
  const selectedFocusLabels = FOCUS_OPTIONS.filter((item) =>
    focuses.includes(item.id)
  ).map((item) => item.label);
  const tzMeta =
    COMMON_TIMEZONES.find((item) => item.value === timezone)?.label ?? timezone;

  const toggleFocus = (id: OnboardingFocus) => {
    setFocuses((prev) => {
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
      const updated = await updateMyPreferencesApi(token, {
        timezone,
        onboarding_focus: primaryFocus,
        onboarding_focuses: focuses,
        onboarding_goal: goal.trim() || null,
        onboarding_completed: true,
      });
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
      <div className="mb-4 flex w-full max-w-lg items-center justify-between gap-2">
        <span className="text-base font-semibold tracking-tight">Core Planner</span>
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

      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <ProgressBar
          completed={step}
          total={TOTAL_STEPS}
          label={`Passo ${step} de ${TOTAL_STEPS}`}
          barClassName={MODULE_THEMES[primaryFocus].progressBar}
        />

        {step === 1 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                Quais são seus focos principais agora?
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Selecione um ou mais módulos. Todos ficam disponíveis gratuitamente e você
                pode personalizar a barra lateral depois em Conta.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FOCUS_OPTIONS.map((option) => {
                const selected = focuses.includes(option.id);
                const theme = MODULE_THEMES[option.id];
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleFocus(option.id)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-950/40'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-full ${theme.accentBg}`}
                      />
                      <span className="text-sm font-semibold">{option.label}</span>
                    </div>
                    <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                Defina uma meta simples (opcional)
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Uma frase curta para lembrar o que você quer priorizar nas próximas
                semanas.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Sua meta
              </label>
              <input
                type="text"
                maxLength={160}
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                placeholder="Ex.: Registrar meus hábitos todos os dias"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <p className="mt-1 text-right text-[11px] text-slate-400">
                {goal.length}/160
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Sugestões rápidas:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {GOAL_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setGoal(suggestion)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">
                Confirme seu fuso horário
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Usado para calcular o dia atual no checklist, frase do dia e datas
                exibidas.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Fuso horário
              </label>
              <select
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="mt-5 space-y-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Tudo pronto</h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Revise suas preferências. Você pode ajustar tudo depois na aba Conta.
              </p>
            </div>

            <dl className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Focos selecionados
                </dt>
                <dd className="text-right font-semibold">
                  {selectedFocusLabels.join(', ')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Fuso horário
                </dt>
                <dd className="truncate font-medium">{tzMeta}</dd>
              </div>
              <div className="flex flex-col gap-0.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                <dt className="text-xs text-slate-500 dark:text-slate-400">Meta</dt>
                <dd className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {goal.trim() || 'Nenhuma meta definida'}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-between gap-2">
          {step > 1 ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep((prev) => prev - 1)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Voltar
            </button>
          ) : (
            <div />
          )}

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={() => setStep((prev) => prev + 1)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              Continuar
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {saving ? 'Salvando...' : 'Começar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
