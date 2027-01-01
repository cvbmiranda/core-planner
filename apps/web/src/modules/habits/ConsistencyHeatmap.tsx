import { useState } from 'react';
import { Flame } from 'lucide-react';
import type { Habit, HabitLog } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  addLocalDays,
  formatLocalDatePtBR,
  formatMonthShortPtBR,
  getDayOfWeekFromKey,
} from '../../shared/utils/date';
import { AppSelect } from '../../shared/components/AppSelect';

interface ConsistencyHeatmapProps {
  endDate: string;
  weeks?: number;
  habits: Habit[];
  logs: HabitLog[];
  onSelectDate?: (dateKey: string) => void;
}

const ROW_LABELS = ['', 'Seg', '', 'Qua', '', 'Sex', ''] as const;

function getIntensityClass(count: number, maxCount: number): string {
  if (count <= 0) {
    return 'bg-slate-100 dark:bg-slate-800/80';
  }
  const ratio = maxCount > 0 ? count / maxCount : 1;
  if (ratio <= 0.25) {
    return 'bg-emerald-200 dark:bg-emerald-950';
  }
  if (ratio <= 0.5) {
    return 'bg-emerald-400 dark:bg-emerald-800';
  }
  if (ratio <= 0.75) {
    return 'bg-emerald-500 dark:bg-emerald-600';
  }
  return 'bg-emerald-600 dark:bg-emerald-400';
}

export function ConsistencyHeatmap({
  endDate,
  weeks = 12,
  habits,
  logs,
  onSelectDate,
}: ConsistencyHeatmapProps) {
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');

  // Align grid to real weekdays (Dom=0..Sáb=6) using timezone-safe YYYY-MM-DD arithmetic
  const endDayOfWeek = getDayOfWeekFromKey(endDate);
  const startOfCurrentWeek = addLocalDays(endDate, -endDayOfWeek);
  const gridStartDate = addLocalDays(startOfCurrentWeek, -(weeks - 1) * 7);

  const filteredLogs =
    selectedHabitId === 'all'
      ? logs
      : logs.filter((log) => log.habit_id === selectedHabitId);

  const countsByDate = new Map<string, number>();
  let totalCompletedInPeriod = 0;
  for (const log of filteredLogs) {
    if (log.completed && log.log_date >= gridStartDate && log.log_date <= endDate) {
      countsByDate.set(log.log_date, (countsByDate.get(log.log_date) ?? 0) + 1);
      totalCompletedInPeriod += 1;
    }
  }

  let maxCount = 0;
  const columns: {
    monthLabel: string;
    cells: ({ dateKey: string; count: number } | null)[];
  }[] = [];

  let prevMonthKey = '';
  for (let w = 0; w < weeks; w += 1) {
    const weekStart = addLocalDays(gridStartDate, w * 7);
    const monthKey = weekStart.slice(0, 7);
    const monthLabel = monthKey !== prevMonthKey ? formatMonthShortPtBR(monthKey) : '';
    prevMonthKey = monthKey;

    const cells: ({ dateKey: string; count: number } | null)[] = [];
    for (let d = 0; d < 7; d += 1) {
      const dateKey = addLocalDays(weekStart, d);
      if (dateKey > endDate) {
        cells.push(null);
      } else {
        const count = countsByDate.get(dateKey) ?? 0;
        if (count > maxCount) {
          maxCount = count;
        }
        cells.push({ dateKey, count });
      }
    }

    columns.push({ monthLabel, cells });
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.habits.iconPill}`}
          >
            <Flame className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">
              Mapa de Consistência
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Últimas {weeks} semanas • {totalCompletedInPeriod}{' '}
              {totalCompletedInPeriod === 1
                ? 'registro concluído'
                : 'registros concluídos'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {habits.length > 0 && (
            <label className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="shrink-0">Filtrar:</span>
              <AppSelect
                value={selectedHabitId}
                onChange={(event) => setSelectedHabitId(event.target.value)}
                aria-label="Filtrar mapa de consistência por hábito"
                className="max-w-[180px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="all">Todos os hábitos</option>
                {habits.map((habit) => (
                  <option key={habit.id} value={habit.id}>
                    {habit.title}
                  </option>
                ))}
              </AppSelect>
            </label>
          )}

          <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Menos</span>
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-100 dark:bg-slate-800/80" />
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-950" />
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-400 dark:bg-emerald-800" />
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500 dark:bg-emerald-600" />
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-400" />
            <span>Mais</span>
          </div>
        </div>
      </div>

      {/* Compact calendar-style heatmap with internal horizontal scroll on narrow mobile */}
      <div className="mt-4 overflow-x-auto pb-1">
        <div
          className="inline-flex items-start gap-2"
          role="grid"
          aria-label="Mapa de consistência de hábitos"
        >
          {/* Weekday row labels */}
          <div className="flex shrink-0 flex-col gap-1.5 pt-5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
            {ROW_LABELS.map((label, idx) => (
              <span key={idx} className="flex h-3.5 items-center leading-none sm:h-4">
                {label}
              </span>
            ))}
          </div>

          {/* 12 weekly columns */}
          <div className="flex gap-1.5">
            {columns.map((column, weekIdx) => (
              <div key={weekIdx} className="flex flex-col gap-1.5" role="row">
                <span className="h-3.5 text-[10px] font-medium leading-none text-slate-400 dark:text-slate-500">
                  {column.monthLabel}
                </span>
                {column.cells.map((cell, dayIdx) => {
                  if (!cell) {
                    return (
                      <span
                        key={dayIdx}
                        aria-hidden="true"
                        className="h-3.5 w-3.5 rounded-xs bg-transparent sm:h-4 sm:w-4"
                      />
                    );
                  }
                  const tooltip = `${formatLocalDatePtBR(cell.dateKey)}: ${cell.count} ${
                    cell.count === 1 ? 'hábito concluído' : 'hábitos concluídos'
                  }`;
                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      title={tooltip}
                      aria-label={tooltip}
                      onClick={() => onSelectDate?.(cell.dateKey)}
                      className={`h-3.5 w-3.5 rounded-xs transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-emerald-500 sm:h-4 sm:w-4 ${getIntensityClass(
                        cell.count,
                        maxCount
                      )}`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {totalCompletedInPeriod === 0 && (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Nenhum hábito marcado como concluído neste período. Marque itens no checklist
          acima para preencher o calendário.
        </p>
      )}
    </section>
  );
}
