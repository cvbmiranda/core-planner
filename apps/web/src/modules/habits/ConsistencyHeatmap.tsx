import type { HabitLog } from '@core-planner/shared-types';
import { addLocalDays, formatLocalDatePtBR } from '../../shared/utils/date';

interface ConsistencyHeatmapProps {
  endDate: string;
  weeks?: number;
  logs: HabitLog[];
  onSelectDate?: (dateKey: string) => void;
}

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
  logs,
  onSelectDate,
}: ConsistencyHeatmapProps) {
  const totalDays = weeks * 7;
  const startDate = addLocalDays(endDate, -(totalDays - 1));

  const countsByDate = new Map<string, number>();
  for (const log of logs) {
    if (log.completed) {
      countsByDate.set(log.log_date, (countsByDate.get(log.log_date) ?? 0) + 1);
    }
  }

  let maxCount = 0;
  const days: { dateKey: string; count: number }[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    const dateKey = addLocalDays(startDate, i);
    const count = countsByDate.get(dateKey) ?? 0;
    if (count > maxCount) {
      maxCount = count;
    }
    days.push({ dateKey, count });
  }

  const columns: { dateKey: string; count: number }[][] = [];
  for (let w = 0; w < weeks; w += 1) {
    columns.push(days.slice(w * 7, (w + 1) * 7));
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Mapa de Consistência</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Últimas {weeks} semanas ({totalDays} dias)
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Menos</span>
          <span className="h-3 w-3 rounded-xs bg-slate-100 dark:bg-slate-800/80" />
          <span className="h-3 w-3 rounded-xs bg-emerald-200 dark:bg-emerald-950" />
          <span className="h-3 w-3 rounded-xs bg-emerald-400 dark:bg-emerald-800" />
          <span className="h-3 w-3 rounded-xs bg-emerald-500 dark:bg-emerald-600" />
          <span className="h-3 w-3 rounded-xs bg-emerald-600 dark:bg-emerald-400" />
          <span>Mais</span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5" role="grid" aria-label="Mapa de consistência de hábitos">
          {columns.map((week, weekIdx) => (
            <div key={weekIdx} className="flex flex-col gap-1.5" role="row">
              {week.map((day) => {
                const tooltip = `${formatLocalDatePtBR(day.dateKey)}: ${day.count} ${
                  day.count === 1 ? 'hábito concluído' : 'hábitos concluídos'
                }`;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    title={tooltip}
                    aria-label={tooltip}
                    onClick={() => onSelectDate?.(day.dateKey)}
                    className={`h-3.5 w-3.5 rounded-xs transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-indigo-500 ${getIntensityClass(
                      day.count,
                      maxCount
                    )}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
