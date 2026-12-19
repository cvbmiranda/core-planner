import type { MonthlyCashflowPoint } from '@core-planner/shared-types';
import { formatCentsBRL } from './finance.api';

interface CashflowChartProps {
  series: MonthlyCashflowPoint[];
}

function formatMonthShort(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, 1);
  return new Intl.DateTimeFormat('pt-BR', { month: 'short' })
    .format(date)
    .replace('.', '');
}

export function CashflowChart({ series }: CashflowChartProps) {
  const hasAnyData = series.some(
    (point) =>
      point.income_cents !== 0 ||
      point.expense_cents !== 0 ||
      point.net_worth_cents !== 0
  );

  if (series.length === 0 || !hasAnyData) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">
          Receita vs. Despesa e Patrimônio
        </h2>
        <p className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Adicione transações para visualizar o fluxo mensal e a evolução do patrimônio.
        </p>
      </section>
    );
  }

  // Bar chart dimensions & safe scale
  const barWidth = 420;
  const barHeight = 160;
  const padX = 24;
  const padTop = 14;
  const padBottom = 26;
  const plotHeight = barHeight - padTop - padBottom;
  const plotWidth = barWidth - padX * 2;
  const maxBarCents = Math.max(
    1,
    ...series.flatMap((point) => [point.income_cents, point.expense_cents])
  );
  const groupWidth = plotWidth / Math.max(1, series.length);
  const singleBarW = Math.min(18, Math.max(8, groupWidth * 0.28));

  // Net worth line chart dimensions & safe scale
  const lineWidth = 420;
  const lineHeight = 140;
  const linePlotHeight = lineHeight - padTop - padBottom;
  const linePlotWidth = lineWidth - padX * 2;
  const netValues = series.map((point) => point.net_worth_cents);
  const minNet = Math.min(...netValues);
  const maxNet = Math.max(...netValues);
  const netRange = maxNet - minNet;

  const linePoints = series.map((point, index) => {
    const x =
      series.length > 1
        ? padX + (index / (series.length - 1)) * linePlotWidth
        : padX + linePlotWidth / 2;
    const y =
      netRange === 0
        ? padTop + linePlotHeight / 2
        : padTop + linePlotHeight - ((point.net_worth_cents - minNet) / netRange) * linePlotHeight;
    return { x, y, point };
  });

  const polylinePoints = linePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Receita vs. Despesa */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Receita vs. Despesa</h2>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Receita
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
              Despesa
            </span>
          </div>
        </div>

        <svg
          viewBox={`0 0 ${barWidth} ${barHeight}`}
          className="h-44 w-full"
          role="img"
          aria-label="Gráfico de barras de receita versus despesa dos últimos 6 meses"
        >
          <line
            x1={padX}
            y1={padTop + plotHeight}
            x2={barWidth - padX}
            y2={padTop + plotHeight}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="1"
          />
          {series.map((point, index) => {
            const centerX = padX + groupWidth * index + groupWidth / 2;
            const incH = (point.income_cents / maxBarCents) * plotHeight;
            const expH = (point.expense_cents / maxBarCents) * plotHeight;
            const incY = padTop + plotHeight - incH;
            const expY = padTop + plotHeight - expH;

            return (
              <g key={point.month}>
                <rect
                  x={centerX - singleBarW - 2}
                  y={incY}
                  width={singleBarW}
                  height={Math.max(0, incH)}
                  rx="3"
                  className="fill-emerald-500 dark:fill-emerald-400"
                >
                  <title>{`${point.month} — Receita: ${formatCentsBRL(point.income_cents)}`}</title>
                </rect>
                <rect
                  x={centerX + 2}
                  y={expY}
                  width={singleBarW}
                  height={Math.max(0, expH)}
                  rx="3"
                  className="fill-rose-500 dark:fill-rose-400"
                >
                  <title>{`${point.month} — Despesa: ${formatCentsBRL(point.expense_cents)}`}</title>
                </rect>
                <text
                  x={centerX}
                  y={barHeight - 8}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] capitalize dark:fill-slate-400"
                >
                  {formatMonthShort(point.month)}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* Evolução do Patrimônio */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Evolução do Patrimônio</h2>
          <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Últimos {series.length} meses
          </span>
        </div>

        <svg
          viewBox={`0 0 ${lineWidth} ${lineHeight}`}
          className="h-44 w-full"
          role="img"
          aria-label="Gráfico de linha de evolução do patrimônio acumulado"
        >
          <line
            x1={padX}
            y1={padTop + linePlotHeight}
            x2={lineWidth - padX}
            y2={padTop + linePlotHeight}
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="1"
          />
          <polyline
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
            className="stroke-indigo-600 dark:stroke-indigo-400"
          />
          {linePoints.map(({ x, y, point }) => (
            <g key={point.month}>
              <circle
                cx={x}
                cy={y}
                r="4"
                className="fill-indigo-600 stroke-white stroke-2 dark:fill-indigo-400 dark:stroke-slate-900"
              >
                <title>{`${point.month} — Patrimônio: ${formatCentsBRL(point.net_worth_cents)}`}</title>
              </circle>
              <text
                x={x}
                y={lineHeight - 8}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] capitalize dark:fill-slate-400"
              >
                {formatMonthShort(point.month)}
              </text>
            </g>
          ))}
        </svg>
      </section>
    </div>
  );
}
