import type { CategoryBreakdownItem } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { formatCentsBRL } from './finance.api';

interface CategoryBreakdownProps {
  items: CategoryBreakdownItem[];
  totalExpenseCents: number;
}

export function CategoryBreakdown({
  items,
  totalExpenseCents,
}: CategoryBreakdownProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Gastos por Categoria</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total de despesas no mês: {formatCentsBRL(totalExpenseCents)}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhuma despesa registrada neste mês.
        </p>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => (
            <div key={item.category} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="capitalize text-slate-700 dark:text-slate-200">
                  {item.category}
                </span>
                <span className="tabular-nums text-slate-600 dark:text-slate-400">
                  {formatCentsBRL(item.amount_cents)}
                </span>
              </div>
              <ProgressBar
                completed={item.percentage}
                total={100}
                label={`Participação de ${item.category}`}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
