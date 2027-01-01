import { CalendarCheck2, Plus, Sparkles } from 'lucide-react';
import type { Habit, HabitColor, HabitLog } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  getDayOfWeekFromKey,
  isScheduledOnDay,
} from '../../shared/utils/date';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

const DOT_COLOR_MAP: Record<HabitColor, string> = {
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
};

interface HabitChecklistProps {
  selectedDate: string;
  onChangeDate: (dateKey: string) => void;
  habits: Habit[];
  logs: HabitLog[];
  pendingHabitIds: Set<string>;
  onToggleHabit: (habitId: string) => void;
  onEditHabit: (habit: Habit) => void;
  onDeleteHabit: (habit: Habit) => void;
  onCreateHabit: () => void;
  onApplyTemplate?: () => void;
  applyingTemplate?: boolean;
}

export function HabitChecklist({
  selectedDate,
  onChangeDate,
  habits,
  logs,
  pendingHabitIds,
  onToggleHabit,
  onEditHabit,
  onDeleteHabit,
  onCreateHabit,
  onApplyTemplate,
  applyingTemplate = false,
}: HabitChecklistProps) {
  const dayOfWeek = getDayOfWeekFromKey(selectedDate);
  const scheduledHabits = habits.filter(
    (habit) => habit.active && isScheduledOnDay(habit.days_mask, dayOfWeek)
  );

  const completedSet = new Set(
    logs
      .filter((log) => log.log_date === selectedDate && log.completed)
      .map((log) => log.habit_id)
  );

  const completedCount = scheduledHabits.filter((habit) =>
    completedSet.has(habit.id)
  ).length;

  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 ${MODULE_THEMES.habits.cardTopBorder}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
          >
            <CalendarCheck2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">Checklist do Dia</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatLocalDatePtBR(selectedDate)}
            </p>
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span>Data:</span>
          <AppDatePicker
            value={selectedDate}
            onChange={(event) => {
              if (event.target.value) {
                onChangeDate(event.target.value);
              }
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
      </div>

      {scheduledHabits.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
          <span
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${MODULE_THEMES.habits.iconPill}`}
          >
            <CalendarCheck2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {habits.length === 0
                ? 'Você ainda não tem hábitos cadastrados'
                : 'Nenhum hábito agendado para este dia'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {habits.length === 0
                ? 'Comece criando um hábito simples e escolha os dias da semana.'
                : 'Selecione outra data ou adicione um hábito para este dia da semana.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onCreateHabit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Novo hábito</span>
            </button>
            {habits.length === 0 && onApplyTemplate && (
              <button
                type="button"
                disabled={applyingTemplate}
                onClick={onApplyTemplate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition-colors duration-150 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{applyingTemplate ? 'Aplicando...' : 'Aplicar rotina modelo'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="mt-4">
            <ProgressBar
              completed={completedCount}
              total={scheduledHabits.length}
              label="Concluídos no dia"
              barClassName={MODULE_THEMES.habits.progressBar}
            />
          </div>

          <ul className="mt-4 space-y-2">
            {scheduledHabits.map((habit) => {
              const isCompleted = completedSet.has(habit.id);
              const isPending = pendingHabitIds.has(habit.id);

              return (
                <li
                  key={habit.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 transition-colors duration-150 dark:border-slate-800 dark:bg-slate-950/40"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isCompleted}
                      disabled={isPending}
                      onChange={() => onToggleHabit(habit.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600 dark:border-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT_COLOR_MAP[habit.color]}`}
                        />
                        <span
                          className={`truncate text-sm font-medium ${
                            isCompleted
                              ? 'text-slate-400 line-through dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </div>
                      {habit.description && (
                        <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                          {habit.description}
                        </p>
                      )}
                    </div>
                  </label>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEditHabit(habit)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors duration-150 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
