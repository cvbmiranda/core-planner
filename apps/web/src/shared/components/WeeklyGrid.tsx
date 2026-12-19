import { isScheduledOnDay, WEEKDAYS } from '../utils/date';

export interface WeeklyGridItem {
  id: string;
  title: string;
  daysMask: number;
  colorClass?: string;
}

interface WeeklyGridProps {
  items: WeeklyGridItem[];
  highlightedDayIndex?: number;
  emptyMessage?: string;
}

export function WeeklyGrid({
  items,
  highlightedDayIndex,
  emptyMessage = 'Nenhum item configurado para a rotina semanal.',
}: WeeklyGridProps) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800">
            <th className="py-2 pr-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
              Hábito
            </th>
            {WEEKDAYS.map((day) => {
              const isHighlighted = day.index === highlightedDayIndex;
              return (
                <th
                  key={day.index}
                  className={`px-1.5 py-2 text-center text-xs font-semibold ${
                    isHighlighted
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {day.short}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((item) => (
            <tr key={item.id}>
              <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">
                {item.title}
              </td>
              {WEEKDAYS.map((day) => {
                const scheduled = isScheduledOnDay(item.daysMask, day.index);
                return (
                  <td key={day.index} className="px-1.5 py-2.5 text-center">
                    <span
                      title={`${item.title} — ${day.label}: ${scheduled ? 'Agendado' : 'Folga'}`}
                      aria-label={`${day.label}: ${scheduled ? 'Agendado' : 'Folga'}`}
                      className={`mx-auto block h-5 w-5 rounded-md transition-colors ${
                        scheduled
                          ? (item.colorClass ?? 'bg-indigo-500 dark:bg-indigo-400')
                          : 'bg-slate-100 dark:bg-slate-800/70'
                      }`}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
