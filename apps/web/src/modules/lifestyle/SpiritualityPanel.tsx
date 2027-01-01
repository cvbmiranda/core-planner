import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookHeart,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Compass,
  Flame,
  HeartHandshake,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  SpiritualityDailyPassage,
  SpiritualityEntry,
  SpiritualitySettings,
  SpiritualityTradition,
} from '@core-planner/shared-types';
import {
  addLocalDays,
  formatLocalDatePtBR,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import {
  createSpiritualityEntryApi,
  deleteSpiritualityEntryApi,
  fetchSpiritualityDaily,
  fetchSpiritualityEntries,
  fetchSpiritualitySettings,
  updateSpiritualitySettingsApi,
} from './lifestyle.api';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

interface TraditionMeta {
  value: SpiritualityTradition;
  label: string;
  subtitle: string;
  dailyLabel: string;
  intentionLabel: string;
  intentionPlaceholder: string;
}

const TRADITIONS: readonly TraditionMeta[] = [
  {
    value: 'christian',
    label: 'Cristianismo',
    subtitle: 'Versículos bíblicos diários, devocional e oração.',
    dailyLabel: 'Versículo do Dia',
    intentionLabel: 'Oração ou pedido do momento',
    intentionPlaceholder: 'Ex.: Peço sabedoria e paz para as decisões desta semana...',
  },
  {
    value: 'spiritist',
    label: 'Espiritismo',
    subtitle: 'Trechos de O Evangelho, O Livro dos Espíritos e prece.',
    dailyLabel: 'Mensagem do Dia',
    intentionLabel: 'Prece ou intenção de luz',
    intentionPlaceholder:
      'Ex.: Gratidão pelo amparo e serenidade para agir com caridade...',
  },
  {
    value: 'stoic',
    label: 'Estoicismo',
    subtitle: 'Marco Aurélio, Sêneca e Epicteto para clareza e virtude.',
    dailyLabel: 'Meditação Estoica do Dia',
    intentionLabel: 'Princípio ou virtude para hoje',
    intentionPlaceholder: 'Ex.: Focar apenas no que está sob meu controle...',
  },
  {
    value: 'buddhist',
    label: 'Budismo',
    subtitle: 'Dhammapada, atenção plena, serenidade e compaixão.',
    dailyLabel: 'Ensinamento do Dia',
    intentionLabel: 'Intenção de atenção plena',
    intentionPlaceholder: 'Ex.: Responder com calma e estar presente nas conversas...',
  },
  {
    value: 'islamic',
    label: 'Islamismo',
    subtitle: 'Versículos do Alcorão, paciência, gratidão e súplica.',
    dailyLabel: 'Versículo do Dia',
    intentionLabel: 'Súplica ou gratidão do momento',
    intentionPlaceholder: 'Ex.: Agradeço pela saúde e peço firmeza nas ações de hoje...',
  },
  {
    value: 'jewish',
    label: 'Judaísmo',
    subtitle: 'Salmos, Pirkei Avot, sabedoria prática e gratidão.',
    dailyLabel: 'Passagem do Dia',
    intentionLabel: 'Intenção ou gratidão (Kavaná)',
    intentionPlaceholder: 'Ex.: Agir com justiça e alegria na minha porção de hoje...',
  },
  {
    value: 'universal',
    label: 'Reflexão Universal',
    subtitle: 'Mensagens filosóficas e humanas sem vínculo religioso.',
    dailyLabel: 'Mensagem do Dia',
    intentionLabel: 'Intenção ou gratidão do momento',
    intentionPlaceholder: 'Ex.: Manter presença, leveza e clareza hoje...',
  },
];

const FOCUS_THEMES = [
  'Paz & Serenidade',
  'Sabedoria & Propósito',
  'Gratidão & Fé',
  'Disciplina Interior',
] as const;

const TIME_PRESETS = ['07:00', '12:30', '21:30'] as const;

function computeDevotionalStreak(entries: SpiritualityEntry[], todayKey: string): number {
  const uniqueDates = new Set(entries.map((e) => e.entry_date));
  let streak = 0;
  let cursor = uniqueDates.has(todayKey) ? todayKey : addLocalDays(todayKey, -1);
  while (uniqueDates.has(cursor)) {
    streak += 1;
    cursor = addLocalDays(cursor, -1);
  }
  return streak;
}

interface SpiritualityPanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function SpiritualityPanel({ token, onUnauthorized }: SpiritualityPanelProps) {
  const todayKey = getLocalTodayKey();
  const [settings, setSettings] = useState<SpiritualitySettings | null>(null);
  const [daily, setDaily] = useState<SpiritualityDailyPassage | null>(null);
  const [entries, setEntries] = useState<SpiritualityEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interview (onboarding) state
  const [showInterview, setShowInterview] = useState(false);
  const [interviewStep, setInterviewStep] = useState<1 | 2>(1);
  const [draftTradition, setDraftTradition] =
    useState<SpiritualityTradition>('christian');
  const [draftFocus, setDraftFocus] = useState<string>('Paz & Serenidade');
  const [draftTime, setDraftTime] = useState<string>('07:00');
  const [savingSettings, setSavingSettings] = useState(false);

  // Devotional composer state
  const [reflection, setReflection] = useState('');
  const [intention, setIntention] = useState('');
  const [actionStep, setActionStep] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchSpiritualitySettings(token),
      fetchSpiritualityDaily(token, todayKey),
      fetchSpiritualityEntries(token),
    ])
      .then(([loadedSettings, loadedDaily, loadedEntries]) => {
        if (cancelled) return;
        setSettings(loadedSettings);
        setDaily(loadedDaily);
        setEntries(loadedEntries);
        setDraftTradition(loadedSettings.tradition);
        setDraftFocus(loadedSettings.focus_theme ?? 'Paz & Serenidade');
        setDraftTime(loadedSettings.preferred_time ?? '07:00');
        setShowInterview(!loadedSettings.configured);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar espiritualidade.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, todayKey, onUnauthorized]);

  const traditionMeta = useMemo(
    () =>
      TRADITIONS.find((t) => t.value === (settings?.tradition ?? 'universal')) ??
      TRADITIONS[TRADITIONS.length - 1],
    [settings?.tradition]
  );

  const streakDays = useMemo(
    () => computeDevotionalStreak(entries, todayKey),
    [entries, todayKey]
  );

  const doneToday = useMemo(
    () => entries.some((e) => e.entry_date === todayKey),
    [entries, todayKey]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.reference.toLowerCase().includes(q) ||
        e.passage.toLowerCase().includes(q) ||
        (e.reflection ?? '').toLowerCase().includes(q) ||
        (e.intention ?? '').toLowerCase().includes(q) ||
        (e.action_step ?? '').toLowerCase().includes(q)
    );
  }, [entries, searchQuery]);

  const handleFinishInterview = async (event: FormEvent) => {
    event.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    setError(null);
    try {
      const saved = await updateSpiritualitySettingsApi(token, {
        tradition: draftTradition,
        focus_theme: draftFocus.trim() || null,
        preferred_time: draftTime.trim() || null,
      });
      const refreshedDaily = await fetchSpiritualityDaily(token, todayKey);
      setSettings(saved);
      setDaily(refreshedDaily);
      setShowInterview(false);
      setInterviewStep(1);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar preferências.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveDevotional = async (event: FormEvent) => {
    event.preventDefault();
    if (savingEntry || !daily) return;
    if (!reflection.trim() && !intention.trim() && !actionStep.trim()) {
      setError('Escreva pelo menos uma reflexão, intenção ou passo prático para salvar.');
      return;
    }

    setSavingEntry(true);
    setError(null);
    setSavedFeedback(null);
    try {
      const created = await createSpiritualityEntryApi(token, {
        entry_date: todayKey,
        reference: daily.reference,
        passage: daily.passage,
        reflection: reflection.trim() || null,
        intention: intention.trim() || null,
        action_step: actionStep.trim() || null,
      });
      setEntries((prev) => [created, ...prev]);
      setReflection('');
      setIntention('');
      setActionStep('');
      setSavedFeedback('Devocional salvo no seu diário.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar devocional.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setDeletingId(entryId);
    setError(null);
    try {
      await deleteSpiritualityEntryApi(token, entryId);
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao excluir registro.');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Carregando seu espaço de espiritualidade...
      </div>
    );
  }

  // INTERVIEW / ONBOARDING (first visit or user clicked "Ajustar jornada")
  if (showInterview) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
              <Compass className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Passo {interviewStep} de 2
              </p>
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {interviewStep === 1
                  ? 'Escolha seu caminho espiritual'
                  : 'Personalize seu momento diário'}
              </h2>
            </div>
          </div>

          {settings?.configured && (
            <button
              type="button"
              onClick={() => {
                setShowInterview(false);
                setInterviewStep(1);
              }}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
          )}
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {interviewStep === 1
            ? 'Você escolhe uma única vez — a partir disso, o Core Planner exibe todos os dias um versículo ou mensagem alinhada à sua escolha, com espaço para devocional.'
            : 'Defina o foco das suas reflexões e, se quiser, o horário habitual do seu devocional.'}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
          >
            {error}
          </p>
        )}

        {interviewStep === 1 ? (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {TRADITIONS.map((item) => {
                const selected = draftTradition === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setDraftTradition(item.value)}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500/40 dark:border-rose-500 dark:bg-rose-950/30'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </span>
                      {selected && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
                          strokeWidth={2}
                        />
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setInterviewStep(2)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400"
              >
                <span>Continuar</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleFinishInterview(e)}
            className="mt-5 space-y-5"
          >
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                Qual é o foco principal do seu devocional?
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FOCUS_THEMES.map((theme) => {
                  const active = draftFocus === theme;
                  return (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => setDraftFocus(theme)}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-950/40 dark:text-rose-200'
                          : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300'
                      }`}
                    >
                      <span>{theme}</span>
                      {active && <CheckCircle2 className="h-4 w-4 text-rose-500" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="spirituality-time-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Horário habitual do devocional (opcional)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <AppTimePicker
                  id="spirituality-time-input"
                  value={draftTime}
                  onChange={(e) => setDraftTime(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                {TIME_PRESETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setDraftTime(t)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      draftTime === t
                        ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setInterviewStep(1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                Voltar
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                {savingSettings ? 'Salvando...' : 'Começar meu devocional'}
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  // MAIN DEVOTIONAL VIEW (personalized for the chosen tradition)
  return (
    <div className="space-y-5">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {/* Header stats + subtle reconfigure */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
            <BookHeart className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {traditionMeta.label}
              </h2>
              {settings?.focus_theme && (
                <span className="rounded-full bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                  {settings.focus_theme}
                </span>
              )}
              {settings?.preferred_time && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <Clock className="h-3 w-3" strokeWidth={1.75} />
                  {settings.preferred_time}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doneToday
                ? 'Devocional de hoje registrado.'
                : 'Reserve alguns minutos para ler e anotar sua reflexão de hoje.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold tabular-nums text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
            <Flame className="h-3.5 w-3.5 text-amber-500" strokeWidth={2} />
            {streakDays} {streakDays === 1 ? 'dia' : 'dias'} seguidos
          </span>
          <button
            type="button"
            onClick={() => {
              setInterviewStep(1);
              setShowInterview(true);
            }}
            title="Alterar caminho ou preferências"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Settings2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Preferências</span>
          </button>
        </div>
      </div>

      {/* Daily Passage + Structured Devotional */}
      {daily && (
        <section className="overflow-hidden rounded-2xl border border-rose-200/80 bg-white shadow-xs dark:border-rose-900/50 dark:bg-slate-900">
          {/* Editorial Passage Hero */}
          <div className="border-b border-rose-100 bg-gradient-to-br from-rose-50/90 via-white to-amber-50/40 p-6 dark:border-rose-900/40 dark:from-rose-950/40 dark:via-slate-900 dark:to-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                {traditionMeta.dailyLabel} · {formatLocalDatePtBR(todayKey)}
              </span>
              {doneToday && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                  Feito hoje
                </span>
              )}
            </div>

            <blockquote className="mt-4 text-lg font-medium leading-relaxed text-slate-900 sm:text-xl dark:text-slate-100">
              “{daily.passage}”
            </blockquote>
            <p className="mt-2 text-xs font-semibold tracking-wide text-rose-700 dark:text-rose-400">
              — {daily.reference}
            </p>

            {/* Daily guided reflection prompt */}
            <div className="mt-4 rounded-xl border border-rose-200/70 bg-white/80 px-4 py-3 dark:border-rose-900/40 dark:bg-slate-950/50">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Para refletir hoje
              </p>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                {daily.prompt}
              </p>
            </div>
          </div>

          {/* Devotional Form */}
          <form
            onSubmit={(e) => void handleSaveDevotional(e)}
            className="space-y-4 p-5 sm:p-6"
          >
            <div>
              <label
                htmlFor="devotional-reflection"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                O que essa mensagem fala comigo hoje
              </label>
              <textarea
                id="devotional-reflection"
                rows={3}
                maxLength={1200}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="Anote seus pensamentos, aprendizados ou o que tocou você nesta leitura..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="devotional-intention"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <HeartHandshake
                    className="h-3.5 w-3.5 text-rose-500"
                    strokeWidth={1.75}
                  />
                  {traditionMeta.intentionLabel}
                </label>
                <input
                  id="devotional-intention"
                  type="text"
                  maxLength={600}
                  value={intention}
                  onChange={(e) => setIntention(e.target.value)}
                  placeholder={traditionMeta.intentionPlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="devotional-action"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Passo prático para hoje (opcional)
                </label>
                <input
                  id="devotional-action"
                  type="text"
                  maxLength={400}
                  value={actionStep}
                  onChange={(e) => setActionStep(e.target.value)}
                  placeholder="Ex.: Mandar uma mensagem de carinho, agir com calma..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {savedFeedback ? (
                <p
                  role="status"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                  {savedFeedback}
                </p>
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  Suas anotações ficam salvas no seu diário privado.
                </span>
              )}
              <button
                type="submit"
                disabled={savingEntry}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 dark:bg-rose-500 dark:hover:bg-rose-400"
              >
                <BookmarkCheck className="h-4 w-4" strokeWidth={1.75} />
                {savingEntry ? 'Salvando...' : 'Salvar devocional'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Journal History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Diário de Devocionais ({entries.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Revise suas reflexões, intenções e passos práticos anteriores.
            </p>
          </div>
          {entries.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar no diário..."
                aria-label="Buscar no diário de devocionais"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}
        </div>

        {filteredEntries.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {entries.length === 0
              ? 'Nenhum devocional registrado ainda. Escreva sua primeira reflexão acima.'
              : 'Nenhum registro encontrado para essa busca.'}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {filteredEntries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                        {entry.reference}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        · {formatLocalDatePtBR(entry.entry_date)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs italic text-slate-600 dark:text-slate-400">
                      “{entry.passage}”
                    </p>

                    {entry.reflection && (
                      <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                        {entry.reflection}
                      </p>
                    )}

                    {(entry.intention || entry.action_step) && (
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {entry.intention && (
                          <div className="rounded-lg bg-white/90 px-3 py-2 text-xs dark:bg-slate-900/70">
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
                              Intenção / Oração
                            </span>
                            <p className="mt-0.5 text-slate-700 dark:text-slate-200">
                              {entry.intention}
                            </p>
                          </div>
                        )}
                        {entry.action_step && (
                          <div className="rounded-lg bg-white/90 px-3 py-2 text-xs dark:bg-slate-900/70">
                            <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                              Passo prático
                            </span>
                            <p className="mt-0.5 text-slate-700 dark:text-slate-200">
                              {entry.action_step}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={deletingId === entry.id}
                    onClick={() => void handleDeleteEntry(entry.id)}
                    aria-label="Excluir devocional"
                    className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
