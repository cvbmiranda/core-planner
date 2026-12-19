import { useCallback, useEffect, useState } from 'react';
import type {
  CreateTransactionRequest,
  FinanceSummary as FinanceSummaryData,
  Transaction,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { AlertsBanner } from './AlertsBanner';
import { CashflowChart } from './CashflowChart';
import { CategoryBreakdown } from './CategoryBreakdown';
import {
  createTransactionApi,
  deleteTransactionApi,
  fetchFinanceSummary,
  fetchTransactions,
  formatCentsBRL,
} from './finance.api';
import { FinanceSummary } from './FinanceSummary';
import { TransactionForm } from './TransactionForm';

function getLocalCurrentMonth(): string {
  return getLocalTodayKey().slice(0, 7);
}

interface FinancePageProps {
  token: string;
  onUnauthorized: () => void;
}

export function FinancePage({ token, onUnauthorized }: FinancePageProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(getLocalCurrentMonth);
  const initialCache = getCached<{
    summary: FinanceSummaryData;
    transactions: Transaction[];
  }>(`finance:${selectedMonth}`);
  const [summary, setSummary] = useState<FinanceSummaryData | null>(
    () => initialCache?.summary ?? null
  );
  const [transactions, setTransactions] = useState<Transaction[]>(
    () => initialCache?.transactions ?? []
  );
  const [loading, setLoading] = useState<boolean>(() => initialCache === null);
  const [error, setError] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

  const handleApiError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : fallbackMessage);
    },
    [onUnauthorized]
  );

  const loadData = useCallback(async () => {
    const cacheKey = `finance:${selectedMonth}`;
    const cached = getCached<{
      summary: FinanceSummaryData;
      transactions: Transaction[];
    }>(cacheKey);
    if (!cached) {
      setLoading(true);
    }
    setError(null);
    try {
      const [fetchedSummary, fetchedTransactions] = await Promise.all([
        fetchFinanceSummary(token, selectedMonth),
        fetchTransactions(token, selectedMonth),
      ]);
      setSummary(fetchedSummary);
      setTransactions(fetchedTransactions);
      setCached(cacheKey, {
        summary: fetchedSummary,
        transactions: fetchedTransactions,
      });
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível carregar os dados financeiros.');
    } finally {
      setLoading(false);
    }
  }, [token, selectedMonth, handleApiError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateTransaction = async (payload: CreateTransactionRequest) => {
    await createTransactionApi(token, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    const txMonth = payload.occurred_at.slice(0, 7);
    if (txMonth !== selectedMonth) {
      setSelectedMonth(txMonth);
    } else {
      await loadData();
    }
  };

  const handleDeleteTransaction = async (tx: Transaction) => {
    setDeletingIds((prev) => new Set(prev).add(tx.id));
    setError(null);
    try {
      await deleteTransactionApi(token, tx.id);
      invalidateCachePrefix('finance:');
      invalidateCachePrefix('dashboard:');
      await loadData();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao excluir transação.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(tx.id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Finanças</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Receitas, despesas, categorias e evolução do patrimônio.
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <span>Mês:</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(event) => {
              if (event.target.value) {
                setSelectedMonth(event.target.value);
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading && !summary ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando painel financeiro...
        </div>
      ) : (
        <>
          {summary && <AlertsBanner alerts={summary.alerts} />}
          {summary && <FinanceSummary summary={summary} />}
          {summary && <CashflowChart series={summary.monthly_series} />}
          {summary && (
            <CategoryBreakdown
              items={summary.by_category}
              totalExpenseCents={summary.expense_cents}
            />
          )}

          <TransactionForm onSubmit={handleCreateTransaction} />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold tracking-tight">
              Transações do Mês
            </h2>

            {transactions.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Nenhuma transação registrada neste mês.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {transactions.map((tx) => (
                  <EditableCard
                    key={tx.id}
                    title={tx.description}
                    subtitle={formatLocalDatePtBR(tx.occurred_at)}
                    badge={tx.category}
                    value={`${tx.type === 'income' ? '+' : '-'} ${formatCentsBRL(tx.amount_cents)}`}
                    valueClassName={
                      tx.type === 'income'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                    disabled={deletingIds.has(tx.id)}
                    onDelete={() => handleDeleteTransaction(tx)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
