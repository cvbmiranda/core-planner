import { useState, type FormEvent } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { FinancePeriodReport } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { CategoryBreakdown } from './CategoryBreakdown';
import { formatCentsBRL } from './finance.api';
import { fetchFinancePeriodReport } from './finance-import.api';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface FinanceReportCardProps {
  token: string;
  onUnauthorized: () => void;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function FinanceReportCard({ token, onUnauthorized }: FinanceReportCardProps) {
  const todayKey = getLocalTodayKey();
  const [from, setFrom] = useState<string>(() => `${todayKey.slice(0, 7)}-01`);
  const [to, setTo] = useState<string>(todayKey);
  const [report, setReport] = useState<FinancePeriodReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const loaded = await fetchFinancePeriodReport(token, from, to);
      setReport(loaded);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao gerar relatório.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `core-planner-relatorio-${report.from}-a-${report.to}.json`);
  };

  const handleExportCsv = () => {
    if (!report) return;
    const escapeCell = (val: string) => {
      const safe = /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
      return /[",;\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
    };
    const header = 'Data;Tipo;Categoria;Descrição;Valor (BRL)';
    const rows = report.transactions.map((tx) => {
      const sign = tx.type === 'expense' ? '-' : '';
      const reais = Math.floor(tx.amount_cents / 100);
      const centavos = String(tx.amount_cents % 100).padStart(2, '0');
      return [
        escapeCell(tx.occurred_at),
        escapeCell(tx.type === 'income' ? 'Receita' : 'Despesa'),
        escapeCell(tx.category),
        escapeCell(tx.description),
        escapeCell(`${sign}${reais},${centavos}`),
      ].join(';');
    });
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    downloadBlob(blob, `core-planner-relatorio-${report.from}-a-${report.to}.csv`);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
        >
          <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Relatório por Período
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Consulte totais em qualquer intervalo e exporte em CSV ou JSON.
          </p>
        </div>
      </div>

      <form onSubmit={handleGenerate} className="mt-4 flex flex-wrap items-end gap-2.5">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          De
          <AppDatePicker
            required
            value={from}
            onChange={(event) => {
              if (event.target.value) setFrom(event.target.value);
            }}
            className="mt-1 block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Até
          <AppDatePicker
            required
            value={to}
            onChange={(event) => {
              if (event.target.value) setTo(event.target.value);
            }}
            className="mt-1 block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          {loading ? 'Gerando...' : 'Gerar relatório'}
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {report && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {report.transaction_count} lançamento(s) no período selecionado.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                Exportar JSON
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Receitas
              </dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatCentsBRL(report.income_cents)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Despesas
              </dt>
              <dd className="mt-1 text-base font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                {formatCentsBRL(report.expense_cents)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800/80 dark:bg-slate-950/40">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Saldo
              </dt>
              <dd
                className={`mt-1 text-base font-semibold tabular-nums ${
                  report.balance_cents >= 0
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCentsBRL(report.balance_cents)}
              </dd>
            </div>
          </dl>

          <CategoryBreakdown
            items={report.by_category}
            totalExpenseCents={report.expense_cents}
          />
        </div>
      )}
    </section>
  );
}
