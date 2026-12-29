import { PieChart } from 'lucide-react';
import type { CategoryBreakdownItem } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatCentsBRL } from './finance.api';

const CATEGORY_COLORS: Record<string, { dot: string; bar: string }> = {
  Moradia: {
    dot: 'bg-sky-500',
    bar: 'bg-sky-600 dark:bg-sky-500',
  },
  Alimentação: {
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-600 dark:bg-emerald-500',
  },
  Transporte: {
    dot: 'bg-amber-500',
    bar: 'bg-amber-500 dark:bg-amber-400',
  },
  Saúde: {
    dot: 'bg-rose-500',
    bar: 'bg-rose-600 dark:bg-rose-500',
  },
  Lazer: {
    dot: 'bg-violet-500',
    bar: 'bg-violet-600 dark:bg-violet-500',
  },
  Educação: {
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-600 dark:bg-indigo-500',
  },
  Contas: {
    dot: 'bg-orange-500',
    bar: 'bg-orange-500 dark:bg-orange-400',
  },
};

const CONCENTRATION_ALERT_PCT = 35;

function getCategoryStyle(category: string, percentage: number) {
  const base = CATEGORY_COLORS[category] ?? {
    dot: 'bg-slate-500',
    bar: 'bg-sky-600 dark:bg-sky-500',
  };
  if (percentage >= CONCENTRATION_ALERT_PCT) {
    return {
      dot: base.dot,
      bar: 'bg-amber-500 dark:bg-amber-400',
      exceedsLimit: true,
    };
  }
  return { ...base, exceedsLimit: false };
}

interface CategoryBreakdownProps {
  items: CategoryBreakdownItem[];
  totalExpenseCents: number;
}

export function CategoryBreakdown({ items, totalExpenseCents }: CategoryBreakdownProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
          >
            <PieChart className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Gastos por Categoria
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total de despesas no mês: {formatCentsBRL(totalExpenseCents)}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Limite de alerta: {CONCENTRATION_ALERT_PCT}%
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center dark:border-slate-800">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Nenhuma despesa registrada neste mês
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ao lançar despesas, a distribuição por categoria aparece aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const hasLimit =
              item.limit_cents !== null &&
              item.limit_cents !== undefined &&
              item.limit_cents > 0;
            const limitExceeded = hasLimit && item.amount_cents > (item.limit_cents ?? 0);
            const style = getCategoryStyle(item.category, item.percentage);
            const barClass = limitExceeded ? 'bg-rose-600 dark:bg-rose-500' : style.bar;

            return (
              <div key={item.category} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`}
                    />
                    <span className="truncate text-slate-700 dark:text-slate-200">
                      {item.category}
                    </span>
                    {limitExceeded ? (
                      <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        Acima do limite
                      </span>
                    ) : (
                      style.exceedsLimit && (
                        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Acima de {CONCENTRATION_ALERT_PCT}%
                        </span>
                      )
                    )}
                  </div>
                  <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-400">
                    {formatCentsBRL(item.amount_cents)}
                    {hasLimit ? ` / ${formatCentsBRL(item.limit_cents ?? 0)}` : ''}
                  </span>
                </div>
                <ProgressBar
                  completed={item.percentage}
                  total={100}
                  label={`Participação de ${item.category}`}
                  barClassName={barClass}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
