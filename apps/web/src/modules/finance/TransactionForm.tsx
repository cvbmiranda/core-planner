import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Wallet, X } from 'lucide-react';
import type {
  CreateTransactionRequest,
  TransactionType,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey } from '../../shared/utils/date';
import { parseCurrencyToCents } from './finance.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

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
  onClose: () => void;
  onSubmit: (payload: CreateTransactionRequest) => Promise<void>;
}

export function TransactionForm({ onClose, onSubmit }: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [occurredAt, setOccurredAt] = useState<string>(getLocalTodayKey);
  const [installmentsInput, setInstallmentsInput] = useState<string>('1');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const descriptionInputRef = useRef<HTMLInputElement | null>(null);

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  useEffect(() => {
    descriptionInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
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

    const parsedInstallments = Number(installmentsInput);
    if (
      !Number.isInteger(parsedInstallments) ||
      parsedInstallments < 1 ||
      parsedInstallments > 36
    ) {
      setError('O número de parcelas deve ser um inteiro entre 1 e 36.');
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
        ...(parsedInstallments > 1 ? { installments: parsedInstallments } : {}),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar transação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/15 p-4 backdrop-blur-[3px] dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="cp-section-enter w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <Wallet className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div>
              <h2
                id="transaction-modal-title"
                className="text-base font-semibold tracking-tight"
              >
                Nova Transação
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Registre uma receita ou despesa no seu controle mensal.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de transação"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              aria-pressed={type === 'expense'}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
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
              className={`rounded-lg py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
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
              <label
                htmlFor="tx-description"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Descrição
              </label>
              <input
                ref={descriptionInputRef}
                id="tx-description"
                type="text"
                required
                maxLength={160}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={
                  type === 'income' ? 'Ex.: Salário mensal' : 'Ex.: Supermercado'
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Valor (R$)
              </label>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                onChange={(event) => setAmountInput(event.target.value)}
                placeholder="0,00"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="tx-category"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Categoria
              </label>
              <AppSelect
                id="tx-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </AppSelect>
            </div>

            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Data
              </label>
              <AppDatePicker
                id="tx-date"
                required
                value={occurredAt}
                onChange={(event) => {
                  if (event.target.value) {
                    setOccurredAt(event.target.value);
                  }
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="tx-installments"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Parcelas
              </label>
              <input
                id="tx-installments"
                type="number"
                min={1}
                max={36}
                value={installmentsInput}
                onChange={(event) => setInstallmentsInput(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              {submitting ? 'Salvando...' : 'Adicionar transação'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
