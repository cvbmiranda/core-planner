import { useCallback, useEffect, useState } from 'react';
import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { WEEKDAYS } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { deleteMealApi, fetchMeals, upsertMealApi } from './meals.api';
import { MEAL_SLOTS, MealSlotForm } from './MealSlotForm';

interface MealsPageProps {
  token: string;
  onUnauthorized: () => void;
}

export function MealsPage({ token, onUnauthorized }: MealsPageProps) {
  const initialMeals = getCached<MealEntry[]>('meals:weekly');
  const [meals, setMeals] = useState<MealEntry[]>(() => initialMeals ?? []);
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDay());
  const [editingSlot, setEditingSlot] = useState<{
    dayOfWeek: number;
    slot: MealSlot;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(() => initialMeals === null);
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

  const renderDayColumn = (dayIndex: number, dayLabel: string) => (
    <section
      key={dayIndex}
      className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <h2 className="border-b border-slate-100 pb-2 text-sm font-semibold tracking-tight dark:border-slate-800">
        {dayLabel}
      </h2>

      <div className="space-y-2.5">
        {MEAL_SLOTS.map(({ slot, label }) => {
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
                className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 px-3 py-2.5 dark:border-slate-800"
              >
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {label}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingSlot({ dayOfWeek: dayIndex, slot })}
                  className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                >
                  + Definir
                </button>
              </div>
            );
          }

          return (
            <EditableCard
              key={slot}
              title={entry.title}
              subtitle={entry.notes ?? undefined}
              badge={label}
              onEdit={() => setEditingSlot({ dayOfWeek: dayIndex, slot })}
              onDelete={() => void handleDeleteMeal(entry.id)}
            />
          );
        })}
      </div>
    </section>
  );

  const selectedDayMeta = WEEKDAYS[selectedDay] ?? WEEKDAYS[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Alimentação</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Cardápio semanal organizado por dia e horário das refeições.
        </p>
      </div>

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
          {/* Mobile-first day selector */}
          <div className="space-y-4 lg:hidden">
            <div
              className="grid grid-cols-7 gap-1"
              role="tablist"
              aria-label="Dias da semana"
            >
              {WEEKDAYS.map((day) => {
                const active = day.index === selectedDay;
                return (
                  <button
                    key={day.index}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDay(day.index)}
                    className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
            {renderDayColumn(selectedDayMeta.index, selectedDayMeta.label)}
          </div>

          {/* Desktop weekly columns */}
          <div className="hidden gap-4 lg:grid lg:grid-cols-2 xl:grid-cols-3">
            {WEEKDAYS.map((day) => renderDayColumn(day.index, day.label))}
          </div>
        </>
      )}
    </div>
  );
}
