import { Activity, CalendarClock } from 'lucide-react';
import type { FinanceForecast, FinanceScore } from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatCentsBRL } from './finance.api';

interface FinanceScoreCardProps {
  score: FinanceScore;
  forecast: FinanceForecast;
}

const SCORE_LEVEL_META: Record<
  FinanceScore['level'],
  { label: string; badge: string; bar: string }
> = {
  no_data: {
    label: 'Sem dados',
    badge: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    bar: 'bg-slate-400',
  },
  critical: {
    label: 'Atenção crítica',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    bar: 'bg-rose-600 dark:bg-rose-500',
  },
  attention: {
    label: 'Em alerta',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    bar: 'bg-amber-500 dark:bg-amber-400',
  },
  healthy: {
    label: 'Saudável',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    bar: 'bg-sky-600 dark:bg-sky-500',
  },
  excellent: {
    label: 'Excelente',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    bar: 'bg-emerald-600 dark:bg-emerald-500',
  },
};

export function FinanceScoreCard({ score, forecast }: FinanceScoreCardProps) {
  const meta = SCORE_LEVEL_META[score.level];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Score de Saúde Financeira */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <Activity className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">Score Financeiro</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Equilíbrio entre saldo, poupança e limites do mês
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${meta.badge}`}
          >
            {meta.label}
          </span>
        </div>

        {score.value === null ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-3.5 py-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {score.limits_total_count > 0
              ? `Saldo zerado sem movimentações neste mês (${score.limits_total_count} limite(s) configurado(s)). Lance receitas ou despesas para calcular o score.`
              : 'Saldo zerado sem movimentações neste mês. Lance receitas ou despesas para calcular seu score financeiro.'}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {score.value}
                <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  / 100
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                {score.savings_rate_pct !== null && (
                  <span>
                    Poupança:{' '}
                    <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                      {score.savings_rate_pct}%
                    </strong>
                  </span>
                )}
                {score.limits_total_count > 0 && (
                  <span>
                    Limites ok:{' '}
                    <strong className="tabular-nums text-slate-800 dark:text-slate-200">
                      {score.limits_within_count}/{score.limits_total_count}
                    </strong>
                  </span>
                )}
              </div>
            </div>
            <ProgressBar
              completed={score.value}
              total={100}
              label="Pontuação financeira do mês"
              barClassName={meta.bar}
            />
          </div>
        )}
      </section>

      {/* Previsão do Mês */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <CalendarClock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight">Previsão do Mês</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {forecast.is_current_month
                  ? `Dia ${forecast.days_elapsed} de ${forecast.days_in_month} no mês atual`
                  : forecast.days_elapsed === 0
                    ? 'Mês futuro — sem ritmo diário ainda'
                    : `Mês encerrado (${forecast.days_in_month} dias)`}
              </p>
            </div>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Livre para gastar/dia
              {forecast.remaining_days_in_month > 0
                ? ` (${forecast.remaining_days_in_month}d)`
                : ''}
            </dt>
            <dd
              className={`mt-1 text-sm font-semibold tabular-nums ${
                forecast.safe_to_spend_daily_cents > 0
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {forecast.remaining_days_in_month > 0
                ? formatCentsBRL(forecast.safe_to_spend_daily_cents)
                : '—'}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Gasto médio/dia
            </dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatCentsBRL(forecast.daily_expense_avg_cents)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Gasto projetado
            </dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {formatCentsBRL(forecast.projected_expense_cents)}
            </dd>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Saldo projetado
            </dt>
            <dd
              className={`mt-1 text-sm font-semibold tabular-nums ${
                forecast.projected_balance_cents >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCentsBRL(forecast.projected_balance_cents)}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
