import type { FinanceSummary as FinanceSummaryData } from '@core-planner/shared-types';
import { formatCentsBRL } from './finance.api';

interface FinanceSummaryProps {
  summary: FinanceSummaryData;
}

export function FinanceSummary({ summary }: FinanceSummaryProps) {
  const cards = [
    {
      label: 'Receitas do mês',
      value: formatCentsBRL(summary.income_cents),
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Gastos do mês',
      value: formatCentsBRL(summary.expense_cents),
      accent: 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Saldo do mês',
      value: formatCentsBRL(summary.balance_cents),
      accent:
        summary.balance_cents >= 0
          ? 'text-indigo-600 dark:text-indigo-400'
          : 'text-rose-600 dark:text-rose-400',
    },
    {
      label: 'Patrimônio acumulado',
      value: formatCentsBRL(summary.net_worth_cents),
      accent:
        summary.net_worth_cents >= 0
          ? 'text-slate-900 dark:text-slate-100'
          : 'text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <section
      aria-label="Resumo financeiro"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {card.label}
          </p>
          <p className={`mt-1.5 text-lg font-semibold tabular-nums ${card.accent}`}>
            {card.value}
          </p>
        </div>
      ))}
    </section>
  );
}
