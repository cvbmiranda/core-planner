import { useState, type FormEvent } from 'react';
import type {
  CreateTransactionRequest,
  TransactionType,
} from '@core-planner/shared-types';
import { getLocalTodayKey } from '../../shared/utils/date';
import { parseCurrencyToCents } from './finance.api';

const EXPENSE_CATEGORIES = [
  'Moradia',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Lazer',
  'Educação',
  'Contas',
  'Outros',
];

const INCOME_CATEGORIES = ['Salário', 'Freelance', 'Investimentos', 'Outros'];

interface TransactionFormProps {
  onSubmit: (payload: CreateTransactionRequest) => Promise<void>;
}

export function TransactionForm({ onSubmit }: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [occurredAt, setOccurredAt] = useState<string>(getLocalTodayKey);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const amountCents = parseCurrencyToCents(amountInput);
    if (amountCents === null) {
      setError('Informe um valor válido maior que zero (ex.: 125,50 ou 1.250,00).');
      return;
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setError('Informe uma descrição para a transação.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        type,
        category,
        description: trimmedDescription,
        amount_cents: amountCents,
        occurred_at: occurredAt,
      });
      setDescription('');
      setAmountInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar transação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold tracking-tight">Nova Transação</h2>
      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleTypeChange('expense')}
            aria-pressed={type === 'expense'}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              type === 'expense'
                ? 'bg-rose-600 text-white dark:bg-rose-500'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Despesa
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('income')}
            aria-pressed={type === 'income'}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              type === 'income'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Receita
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Descrição
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={
                type === 'income' ? 'Ex.: Salário mensal' : 'Ex.: Supermercado'
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Valor (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              placeholder="0,00"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Categoria
            </label>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Data
            </label>
            <input
              type="date"
              required
              value={occurredAt}
              onChange={(event) => {
                if (event.target.value) {
                  setOccurredAt(event.target.value);
                }
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {submitting ? 'Salvando...' : 'Adicionar transação'}
          </button>
        </div>
      </form>
    </section>
  );
}
