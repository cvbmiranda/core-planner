import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, FileUp, TrendingUp } from 'lucide-react';
import type { FinanceCashflowProjection } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatMonthPtBR } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { fetchFinanceCashflowProjection, formatCentsBRL } from './finance.api';

interface CashflowProjectionCardProps {
  token: string;
  refreshTrigger: number;
  onOpenImport: () => void;
  onUnauthorized: () => void;
}

export function CashflowProjectionCard({
  token,
  refreshTrigger,
  onOpenImport,
  onUnauthorized,
}: CashflowProjectionCardProps) {
  const [horizon, setHorizon] = useState<3 | 6>(6);
  const [projection, setProjection] = useState<FinanceCashflowProjection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFinanceCashflowProjection(token, horizon)
      .then((data) => {
        if (cancelled) return;
        setProjection(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Erro ao carregar projeção de caixa.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token, horizon, refreshTrigger, onUnauthorized]);

  const hasNegativeMonth =
    projection?.months.some((m) => m.projected_cumulative_cents < 0) ?? false;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
          >
            <TrendingUp className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">
              Fluxo de Caixa e Projeção
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Combina saldo atual, recorrências ativas e contas em aberto (a pagar e a
              receber).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            {([3, 6] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setHorizon(m)}
                aria-pressed={horizon === m}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  horizon === m
                    ? 'bg-sky-600 text-white dark:bg-sky-500'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {m} meses
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            Conciliar CSV/OFX
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {loading && !projection ? (
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Calculando projeção de caixa...
        </p>
      ) : projection ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/40">
            <span className="text-slate-600 dark:text-slate-300">
              Saldo base atual acumulado:
            </span>
            <span
              className={`text-sm font-semibold tabular-nums ${
                projection.base_balance_cents < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatCentsBRL(projection.base_balance_cents)}
            </span>
          </div>

          {hasNegativeMonth && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Atenção: a projeção indica saldo acumulado negativo em pelo menos um dos
                próximos meses.
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3">Mês</th>
                  <th className="px-2 py-2 text-right">Entradas prev.</th>
                  <th className="px-2 py-2 text-right">Saídas prev.</th>
                  <th className="px-2 py-2 text-right">Fluxo do mês</th>
                  <th className="py-2 pl-2 text-right">Saldo acumulado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {projection.months.map((row) => (
                  <tr key={row.month}>
                    <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-100">
                      {formatMonthPtBR(row.month)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCentsBRL(row.projected_income_cents)}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-rose-700 dark:text-rose-400">
                      {formatCentsBRL(row.projected_expense_cents)}
                    </td>
                    <td
                      className={`px-2 py-2.5 text-right font-semibold tabular-nums ${
                        row.projected_net_cents < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatCentsBRL(row.projected_net_cents)}
                    </td>
                    <td
                      className={`py-2.5 pl-2 text-right font-semibold tabular-nums ${
                        row.projected_cumulative_cents < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatCentsBRL(row.projected_cumulative_cents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
