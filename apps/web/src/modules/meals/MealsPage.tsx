import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Droplets,
  Dumbbell,
  FileUp,
  Plus,
  Scale,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getDayOfWeekFromKey, getLocalTodayKey, WEEKDAYS } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { applyStarterTemplateApi } from '../templates/templates.api';
import { BodyProgressPanel } from '../wellness/BodyProgressPanel';
import { FastingHydrationPanel } from '../wellness/FastingHydrationPanel';
import { PdfPlanImporterModal } from '../wellness/PdfPlanImporterModal';
import { WorkoutMedsPanel } from '../wellness/WorkoutMedsPanel';
import { deleteMealApi, fetchMeals, upsertMealApi } from './meals.api';
import { MEAL_SLOTS, MealSlotForm } from './MealSlotForm';

interface MealsPageProps {
  token: string;
  onUnauthorized: () => void;
}

const TOTAL_WEEKLY_SLOTS = WEEKDAYS.length * MEAL_SLOTS.length;

export function MealsPage({ token, onUnauthorized }: MealsPageProps) {
  const [activeSubTab, setActiveSubTab] = useState<
    'menu' | 'fasting' | 'workout' | 'body'
  >('menu');
  const todayDayIndex = getDayOfWeekFromKey(getLocalTodayKey());
  const initialMeals = getCached<MealEntry[]>('meals:weekly');
  const [meals, setMeals] = useState<MealEntry[]>(() => initialMeals ?? []);
  const [selectedDay, setSelectedDay] = useState<number>(todayDayIndex);
  const [menuViewMode, setMenuViewMode] = useState<'day' | 'week'>('day');
  const [editingSlot, setEditingSlot] = useState<{
    dayOfWeek: number;
    slot: MealSlot;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(() => initialMeals === null);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  useEffect(() => {
    let cancelled = false;

    fetchMeals(token)
      .then((loaded) => {
        if (!cancelled) {
          setError(null);
          setCached('meals:weekly', loaded);
          setMeals(loaded);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar o cardápio semanal.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  const mealByKey = new Map<string, MealEntry>();
  for (const entry of meals) {
    mealByKey.set(`${entry.day_of_week}:${entry.meal_slot}`, entry);
  }

  const filledCount = mealByKey.size;
  const pendingCount = Math.max(0, TOTAL_WEEKLY_SLOTS - filledCount);

  const handleSaveSlot = async (
    dayOfWeek: number,
    slot: MealSlot,
    payload: UpsertMealEntryRequest
  ) => {
    const saved = await upsertMealApi(token, dayOfWeek, slot, payload);
    setMeals((prev) => {
      const idx = prev.findIndex(
        (m) => m.day_of_week === dayOfWeek && m.meal_slot === slot
      );
      if (idx === -1) {
        return [...prev, saved];
      }
      const next = [...prev];
      next[idx] = saved;
      return next;
    });
    invalidateCachePrefix('meals:');
    invalidateCachePrefix('dashboard:');
  };

  const handleDeleteMeal = async (mealId: string) => {
    setError(null);
    try {
      await deleteMealApi(token, mealId);
      setMeals((prev) => prev.filter((m) => m.id !== mealId));
      invalidateCachePrefix('meals:');
      invalidateCachePrefix('dashboard:');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao remover refeição.');
    }
  };

  const renderDayColumn = (dayIndex: number, dayLabel: string) => {
    const isToday = dayIndex === todayDayIndex;
    const dayFilledCount = MEAL_SLOTS.reduce(
      (count, { slot }) => (mealByKey.has(`${dayIndex}:${slot}`) ? count + 1 : count),
      0
    );

    return (
      <section
        key={dayIndex}
        aria-current={isToday ? 'date' : undefined}
        className={`flex min-w-0 flex-col gap-2.5 rounded-xl border bg-white p-4 shadow-xs transition-colors dark:bg-slate-900 ${
          isToday
            ? `border-orange-300 ring-1 ring-orange-200/70 dark:border-orange-800 dark:ring-orange-900/50 ${MODULE_THEMES.meals.cardTopBorder}`
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-sm font-semibold tracking-tight">{dayLabel}</h2>
            {isToday && (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${MODULE_THEMES.meals.badge}`}
              >
                Hoje
              </span>
            )}
          </div>
          <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
            {dayFilledCount}/{MEAL_SLOTS.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {MEAL_SLOTS.map(({ slot, label, Icon }) => {
            const entry = mealByKey.get(`${dayIndex}:${slot}`) ?? null;
            const isEditing =
              editingSlot?.dayOfWeek === dayIndex && editingSlot?.slot === slot;

            if (isEditing) {
              return (
                <MealSlotForm
                  key={slot}
                  dayLabel={dayLabel}
                  slotLabel={label}
                  initialEntry={entry}
                  onCancel={() => setEditingSlot(null)}
                  onSave={(payload) => handleSaveSlot(dayIndex, slot, payload)}
                />
              );
            }

            if (!entry) {
              return (
                <div
                  key={slot}
                  className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 px-3 py-2.5 dark:border-slate-800"
                >
                  <span className="inline-flex min-w-0 items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingSlot({ dayOfWeek: dayIndex, slot })}
                    aria-label={`Definir ${label} de ${dayLabel}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-orange-700 transition-colors hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 dark:text-orange-300 dark:hover:bg-orange-950/60"
                  >
                    <Plus className="h-3 w-3" strokeWidth={2} />
                    Definir
                  </button>
                </div>
              );
            }

            const notesParts = entry.notes ? entry.notes.split(' — ') : [];
            const foodItems =
              notesParts[0] && notesParts[0].includes(' | ')
                ? notesParts[0]
                    .split(' | ')
                    .map((item) => item.trim())
                    .filter(Boolean)
                : [];
            const extraObs =
              foodItems.length > 0
                ? notesParts.slice(1).join(' — ').trim()
                : (entry.notes?.trim() ?? '');

            return (
              <div
                key={slot}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition-colors dark:border-slate-800 dark:bg-slate-950/40"
              >
                {entry.image_url && (
                  <img
                    src={entry.image_url}
                    alt={`Foto de ${entry.title}`}
                    className="mb-2.5 h-24 w-full rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                  />
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
                    <Icon className="h-3 w-3" strokeWidth={1.75} />
                    {label}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingSlot({ dayOfWeek: dayIndex, slot })}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteMeal(entry.id)}
                      className="rounded px-1.5 py-0.5 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    >
                      Excluir
                    </button>
                  </div>
                </div>

                {foodItems.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-xs leading-snug text-slate-800 dark:text-slate-200">
                    {foodItems.map((food, idx) => (
                      <li
                        key={`${entry.id}-f-${idx}`}
                        className="flex items-start gap-1.5"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-orange-500/80"
                        />
                        <span>{food}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs font-medium leading-snug text-slate-900 dark:text-slate-100">
                    {entry.title}
                  </p>
                )}

                {extraObs && (
                  <p className="mt-2 border-t border-slate-200/70 pt-1.5 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {extraObs}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const handleApplyMealsTemplate = async () => {
    if (applyingTemplate) return;
    setApplyingTemplate(true);
    setError(null);
    try {
      await applyStarterTemplateApi(token, 'meals-starter');
      const fetched = await fetchMeals(token);
      setMeals(fetched);
      setCached('meals:weekly', fetched);
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao aplicar cardápio modelo.');
    } finally {
      setApplyingTemplate(false);
    }
  };

  const selectedDayMeta =
    WEEKDAYS.find((day) => day.index === selectedDay) ?? WEEKDAYS[0];
  const MealsIcon = MODULE_THEMES.meals.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.meals.iconPill}`}
          >
            <MealsIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">
              Saúde &amp; Bem-estar
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Cardápio semanal, sono, jejum, hidratação, treinos, medicamentos e evolução
              corporal.
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Registros informativos para organização pessoal; não substituem orientação
              médica, nutricional ou de educação física.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeSubTab === 'menu' && (
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-100 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300 dark:hover:bg-orange-950"
            >
              <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
              Importar PDF
            </button>
          )}
          {activeSubTab === 'menu' && !loading && meals.length === 0 && (
            <button
              type="button"
              disabled={applyingTemplate}
              onClick={() => void handleApplyMealsTemplate()}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 transition-colors hover:bg-orange-100 disabled:opacity-50 dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300 dark:hover:bg-orange-950"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              {applyingTemplate ? 'Aplicando...' : 'Aplicar cardápio modelo'}
            </button>
          )}
        </div>
      </div>

      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Seções de Alimentação e Saúde"
      >
        {(
          [
            ['menu', 'Cardápio', UtensilsCrossed],
            ['fasting', 'Água & Sono', Droplets],
            ['workout', 'Treino & Remédios', Dumbbell],
            ['body', 'Corpo & Evolução', Scale],
          ] as const
        ).map(([key, label, TabIcon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeSubTab === key}
            onClick={() => setActiveSubTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
              activeSubTab === key
                ? 'bg-orange-600 text-white shadow-xs dark:bg-orange-500'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <TabIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>

      {activeSubTab === 'fasting' ? (
        <FastingHydrationPanel token={token} onUnauthorized={onUnauthorized} />
      ) : activeSubTab === 'workout' ? (
        <WorkoutMedsPanel token={token} onUnauthorized={onUnauthorized} />
      ) : activeSubTab === 'body' ? (
        <BodyProgressPanel token={token} onUnauthorized={onUnauthorized} />
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Carregando cardápio semanal...
            </div>
          ) : (
            <>
              <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.meals.iconPill}`}
                    >
                      <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <h2 className="text-sm font-semibold tracking-tight">
                      Planejamento da Semana
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {filledCount} {filledCount === 1 ? 'preenchida' : 'preenchidas'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-orange-700 dark:text-orange-300">
                      <Circle className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {pendingCount} {pendingCount === 1 ? 'pendente' : 'pendentes'}
                    </span>
                    <div
                      role="tablist"
                      aria-label="Modo de visualização do cardápio"
                      className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={menuViewMode === 'day'}
                        onClick={() => setMenuViewMode('day')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          menuViewMode === 'day'
                            ? 'bg-white text-orange-700 shadow-xs dark:bg-slate-900 dark:text-orange-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        Por dia
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={menuViewMode === 'week'}
                        onClick={() => setMenuViewMode('week')}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          menuViewMode === 'week'
                            ? 'bg-white text-orange-700 shadow-xs dark:bg-slate-900 dark:text-orange-300'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        Semana
                      </button>
                    </div>
                  </div>
                </div>

                {filledCount > 0 ? (
                  <ProgressBar
                    completed={filledCount}
                    total={TOTAL_WEEKLY_SLOTS}
                    label="Refeições planejadas na semana"
                    barClassName={MODULE_THEMES.meals.progressBar}
                  />
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Nenhuma refeição definida ainda. Escolha um dia e toque em &ldquo;+
                    Definir&rdquo; para montar seu cardápio semanal.
                  </p>
                )}
              </section>

              {menuViewMode === 'day' ? (
                <div className="space-y-4">
                  {/* Barra dos 7 dias (desktop e mobile) sem dia órfão */}
                  <div
                    className="grid grid-cols-7 gap-1.5"
                    role="tablist"
                    aria-label="Dias da semana"
                  >
                    {WEEKDAYS.map((day) => {
                      const active = day.index === selectedDay;
                      const isToday = day.index === todayDayIndex;
                      const count = MEAL_SLOTS.reduce(
                        (acc, { slot }) =>
                          mealByKey.has(`${day.index}:${slot}`) ? acc + 1 : acc,
                        0
                      );
                      return (
                        <button
                          key={day.index}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-label={isToday ? `${day.label} (hoje)` : day.label}
                          onClick={() => {
                            setSelectedDay(day.index);
                            setEditingSlot(null);
                          }}
                          className={`flex min-w-0 flex-col items-center justify-center rounded-xl px-1.5 py-2.5 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                            active
                              ? 'bg-orange-600 text-white shadow-sm dark:bg-orange-500'
                              : isToday
                                ? 'border border-orange-300 bg-orange-50/70 text-orange-800 hover:bg-orange-100/70 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="truncate sm:hidden">{day.short}</span>
                          <span className="hidden truncate sm:inline">{day.label}</span>
                          <span
                            className={`mt-0.5 text-[10px] font-medium tabular-nums ${
                              active
                                ? 'text-white/85'
                                : isToday
                                  ? 'text-orange-600 dark:text-orange-300'
                                  : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {isToday ? `Hoje · ${count}/4` : `${count}/4`}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Grade 2x2 simétrica das 4 refeições do dia selecionado */}
                  {renderDayColumn(selectedDayMeta.index, selectedDayMeta.label)}
                </div>
              ) : (
                /* Visão semanal compacta em 7 linhas simétricas (sem Sábado órfão) */
                <div className="space-y-2.5">
                  {WEEKDAYS.map((day) => {
                    const isToday = day.index === todayDayIndex;
                    return (
                      <section
                        key={day.index}
                        className={`rounded-xl border bg-white p-3.5 shadow-xs dark:bg-slate-900 ${
                          isToday
                            ? 'border-orange-300 ring-1 ring-orange-200/70 dark:border-orange-800 dark:ring-orange-900/50'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold tracking-tight">
                              {day.label}
                            </h3>
                            {isToday && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${MODULE_THEMES.meals.badge}`}
                              >
                                Hoje
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDay(day.index);
                              setMenuViewMode('day');
                            }}
                            className="text-xs font-medium text-orange-700 hover:underline dark:text-orange-300"
                          >
                            Abrir dia →
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                          {MEAL_SLOTS.map(({ slot, label, Icon }) => {
                            const entry = mealByKey.get(`${day.index}:${slot}`) ?? null;
                            return (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => {
                                  setSelectedDay(day.index);
                                  setMenuViewMode('day');
                                }}
                                className="flex min-w-0 flex-col rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-left transition-colors hover:border-orange-300 hover:bg-orange-50/40 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-orange-800"
                              >
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-700 dark:text-orange-300">
                                  <Icon className="h-3 w-3" strokeWidth={1.75} />
                                  {label}
                                </span>
                                <p className="mt-1 line-clamp-2 text-xs text-slate-700 dark:text-slate-200">
                                  {entry ? entry.title : 'Não definido'}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}

      {pdfModalOpen && (
        <PdfPlanImporterModal
          token={token}
          mode="diet"
          onClose={() => setPdfModalOpen(false)}
          onImported={async () => {
            const fetched = await fetchMeals(token);
            setMeals(fetched);
            setCached('meals:weekly', fetched);
            invalidateCachePrefix('meals:');
            invalidateCachePrefix('dashboard:');
          }}
        />
      )}
    </div>
  );
}
