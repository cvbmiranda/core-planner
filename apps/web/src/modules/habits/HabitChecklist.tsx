import type { Habit, HabitColor, HabitLog } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  getDayOfWeekFromKey,
  isScheduledOnDay,
} from '../../shared/utils/date';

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
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Checklist do Dia</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {formatLocalDatePtBR(selectedDate)}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span>Data:</span>
          <input
            type="date"
            value={selectedDate}
            onChange={(event) => {
              if (event.target.value) {
                onChangeDate(event.target.value);
              }
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
      </div>

      <div className="mt-4">
        <ProgressBar
          completed={completedCount}
          total={scheduledHabits.length}
          label="Concluídos no dia"
          barClassName={MODULE_THEMES.habits.progressBar}
        />
      </div>

      {scheduledHabits.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhum hábito ativo programado para este dia da semana.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {scheduledHabits.map((habit) => {
            const isCompleted = completedSet.has(habit.id);
            const isPending = pendingHabitIds.has(habit.id);

            return (
              <li
                key={habit.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 transition-colors dark:border-slate-800 dark:bg-slate-950/40"
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isCompleted}
                    disabled={isPending}
                    onChange={() => onToggleHabit(habit.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-indigo-600 dark:border-slate-700"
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
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHabit(habit)}
                    className="rounded-md px-2 py-1 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    Excluir
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
