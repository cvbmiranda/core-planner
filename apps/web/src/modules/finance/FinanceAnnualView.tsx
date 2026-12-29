import { BarChart3, ChevronLeft, ChevronRight } from 'lucide-react';
import type { FinanceAnnualSummary } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatMonthShortPtBR } from '../../shared/utils/date';
import { CategoryBreakdown } from './CategoryBreakdown';
import { formatCentsBRL } from './finance.api';

interface FinanceAnnualViewProps {
  year: number;
  annual: FinanceAnnualSummary | null;
  loading: boolean;
  onChangeYear: (nextYear: number) => void;
}

export function FinanceAnnualView({
  year,
  annual,
  loading,
  onChangeYear,
}: FinanceAnnualViewProps) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <BarChart3 className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Visão Anual — {year}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Consolidado de receitas, despesas e saldo mês a mês.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangeYear(year - 1)}
              aria-label={`Ver ano ${year - 1}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <span className="min-w-14 text-center text-sm font-semibold tabular-nums">
              {year}
            </span>
            <button
              type="button"
              onClick={() => onChangeYear(year + 1)}
              aria-label={`Ver ano ${year + 1}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {loading && !annual ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Carregando consolidado anual...
          </p>
        ) : annual ? (
          <>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Receita no ano
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCentsBRL(annual.income_cents)}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Despesa no ano
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCentsBRL(annual.expense_cents)}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Saldo anual
                </dt>
                <dd
                  className={`mt-1 text-base font-semibold tabular-nums ${
                    annual.balance_cents >= 0
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCentsBRL(annual.balance_cents)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Mês</th>
                    <th className="py-2 pr-3 text-right font-medium">Receita</th>
                    <th className="py-2 pr-3 text-right font-medium">Despesa</th>
                    <th className="py-2 text-right font-medium">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {annual.months.map((row) => (
                    <tr key={row.month}>
                      <td className="py-2 pr-3 font-medium text-slate-700 dark:text-slate-200">
                        {formatMonthShortPtBR(row.month)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatCentsBRL(row.income_cents)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                        {formatCentsBRL(row.expense_cents)}
                      </td>
                      <td
                        className={`py-2 text-right font-semibold tabular-nums ${
                          row.balance_cents >= 0
                            ? 'text-slate-800 dark:text-slate-100'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {formatCentsBRL(row.balance_cents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      {annual && (
        <CategoryBreakdown
          items={annual.by_category}
          totalExpenseCents={annual.expense_cents}
        />
      )}
    </div>
  );
}
