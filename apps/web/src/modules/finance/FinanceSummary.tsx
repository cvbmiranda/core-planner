import { Landmark, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import type { FinanceSummary as FinanceSummaryData } from '@core-planner/shared-types';
import { formatCentsBRL } from './finance.api';

interface FinanceSummaryProps {
  summary: FinanceSummaryData;
}

export function FinanceSummary({ summary }: FinanceSummaryProps) {
  const balancePositive = summary.balance_cents >= 0;
  const netWorthPositive = summary.net_worth_cents >= 0;

  const cards = [
    {
      label: 'Receitas do mês',
      value: formatCentsBRL(summary.income_cents),
      accent: 'text-emerald-600 dark:text-emerald-400',
      iconPill:
        'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
      Icon: TrendingUp,
    },
    {
      label: 'Gastos do mês',
      value: formatCentsBRL(summary.expense_cents),
      accent: 'text-rose-600 dark:text-rose-400',
      iconPill: 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      Icon: TrendingDown,
    },
    {
      label: 'Saldo do mês',
      value: formatCentsBRL(summary.balance_cents),
      accent: balancePositive
        ? 'text-sky-600 dark:text-sky-400'
        : 'text-rose-600 dark:text-rose-400',
      iconPill: balancePositive
        ? 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400'
        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      Icon: Scale,
    },
    {
      label: 'Patrimônio acumulado',
      value: formatCentsBRL(summary.net_worth_cents),
      accent: netWorthPositive
        ? 'text-slate-900 dark:text-slate-100'
        : 'text-rose-600 dark:text-rose-400',
      iconPill: netWorthPositive
        ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
      Icon: Landmark,
    },
  ];

  return (
    <section
      aria-label="Resumo financeiro"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map(({ label, value, accent, iconPill, Icon }) => (
        <div
          key={label}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {label}
            </p>
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${iconPill}`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
            </span>
          </div>
          <p className={`mt-2 text-lg font-semibold tabular-nums ${accent}`}>{value}</p>
        </div>
      ))}
    </section>
  );
}
