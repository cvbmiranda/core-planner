import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import type {
  CreateFinanceBillRequest,
  FinanceBill,
  FinanceBillKind,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import { formatCentsBRL, parseCurrencyToCents } from './finance.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

interface FinanceBillsCardProps {
  bills: FinanceBill[];
  onCreateBill: (payload: CreateFinanceBillRequest) => Promise<void>;
  onTogglePaid: (bill: FinanceBill) => Promise<void>;
  onReconcileBill?: (bill: FinanceBill) => Promise<void>;
  onDeleteBill: (billId: string) => Promise<void>;
}

const BILL_CATEGORIES = [
  'Contas',
  'Moradia',
  'Educação',
  'Saúde',
  'Transporte',
  'Salário',
  'Freelance',
  'Outros',
];

export function FinanceBillsCard({
  bills,
  onCreateBill,
  onTogglePaid,
  onReconcileBill,
  onDeleteBill,
}: FinanceBillsCardProps) {
  const [kindFilter, setKindFilter] = useState<'all' | FinanceBillKind>('all');
  const [kind, setKind] = useState<FinanceBillKind>('payable');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Contas');
  const [amountInput, setAmountInput] = useState('');
  const [dueDate, setDueDate] = useState<string>(getLocalTodayKey);
  const [submitting, setSubmitting] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const todayKey = getLocalTodayKey();
  const payablePending = bills
    .filter((b) => b.paid_at === null && (b.kind ?? 'payable') === 'payable')
    .reduce((acc, b) => acc + b.amount_cents, 0);
  const receivablePending = bills
    .filter((b) => b.paid_at === null && b.kind === 'receivable')
    .reduce((acc, b) => acc + b.amount_cents, 0);

  const visibleBills = bills.filter((bill) => {
    const billKind = bill.kind ?? 'payable';
    if (kindFilter === 'all') return true;
    return billKind === kindFilter;
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const trimmed = title.trim();
    const amountCents = parseCurrencyToCents(amountInput);
    if (!trimmed) {
      setError('Informe o nome da conta.');
      return;
    }
    if (amountCents === null) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateBill({
        kind,
        title: trimmed,
        category,
        amount_cents: amountCents,
        due_date: dueDate,
      });
      setTitle('');
      setAmountInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar conta.');
    } finally {
      setSubmitting(false);
    }
  };

  const withBusy = async (billId: string, action: () => Promise<void>) => {
    setBusyIds((prev) => new Set(prev).add(billId));
    setError(null);
    try {
      await action();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar conta.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(billId);
        return next;
      });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
          >
            <CalendarCheck2 className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Contas a Pagar e a Receber
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Controle vencimentos e concilie lançamentos direto no extrato.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold tabular-nums">
          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            A pagar: {formatCentsBRL(payablePending)}
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            A receber: {formatCentsBRL(receivablePending)}
          </span>
        </div>
      </div>

      {/* Filter pills */}
      <div
        className="mt-3 flex flex-wrap gap-1.5"
        role="tablist"
        aria-label="Filtrar contas"
      >
        {(
          [
            ['all', 'Todas'],
            ['payable', 'A pagar'],
            ['receivable', 'A receber'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={kindFilter === key}
            onClick={() => setKindFilter(key)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              kindFilter === key
                ? 'bg-sky-600 text-white dark:bg-sky-500'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        <AppSelect
          value={kind}
          onChange={(event) => setKind(event.target.value as FinanceBillKind)}
          aria-label="Tipo de conta"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="payable">A pagar</option>
          <option value="receivable">A receber</option>
        </AppSelect>
        <input
          type="text"
          required
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={kind === 'receivable' ? 'Ex.: Cliente X' : 'Ex.: Conta de luz'}
          aria-label="Nome da conta"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-3 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Categoria da conta"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          {BILL_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </AppSelect>
        <input
          type="text"
          inputMode="decimal"
          required
          value={amountInput}
          onChange={(event) => setAmountInput(event.target.value)}
          placeholder="Valor (R$)"
          aria-label="Valor da conta"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppDatePicker
          required
          value={dueDate}
          onChange={(event) => {
            if (event.target.value) setDueDate(event.target.value);
          }}
          aria-label="Data de vencimento"
          className="min-h-10 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 sm:col-span-1 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="sm:sr-only">Adicionar</span>
        </button>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {visibleBills.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhuma conta cadastrada neste filtro.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
          {visibleBills.map((bill) => {
            const billKind = bill.kind ?? 'payable';
            const isReceivable = billKind === 'receivable';
            const isPaid = bill.paid_at !== null;
            const overdue = !isPaid && bill.due_date < todayKey;
            const busy = busyIds.has(bill.id);
            return (
              <li
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void withBusy(bill.id, () => onTogglePaid(bill))}
                    aria-label={
                      isPaid
                        ? `Desmarcar ${bill.title}`
                        : isReceivable
                          ? `Marcar ${bill.title} como recebida`
                          : `Marcar ${bill.title} como paga`
                    }
                    className="shrink-0 text-slate-400 transition-colors hover:text-emerald-600 disabled:opacity-40 dark:hover:text-emerald-400"
                  >
                    {isPaid ? (
                      <CheckCircle2
                        className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Circle className="h-4.5 w-4.5" strokeWidth={1.75} />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          isReceivable
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {isReceivable ? (
                          <ArrowDownLeft className="h-2.5 w-2.5" strokeWidth={2} />
                        ) : (
                          <ArrowUpRight className="h-2.5 w-2.5" strokeWidth={2} />
                        )}
                        {isReceivable ? 'Receber' : 'Pagar'}
                      </span>
                      <p
                        className={`truncate text-sm font-medium ${
                          isPaid
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {bill.title}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bill.category} • Vence em {formatLocalDatePtBR(bill.due_date)}
                      {overdue && (
                        <span className="ml-1.5 font-semibold text-rose-600 dark:text-rose-400">
                          Atrasada
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      isReceivable
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {isReceivable ? '+' : '-'}
                    {formatCentsBRL(bill.amount_cents)}
                  </span>
                  {!isPaid && onReconcileBill && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void withBusy(bill.id, () => onReconcileBill(bill))}
                      title="Marcar como liquidada e lançar no extrato"
                      className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-100 disabled:opacity-40 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-300 dark:hover:bg-sky-900/50"
                    >
                      <ReceiptText className="h-3 w-3" strokeWidth={1.75} />
                      <span>Conciliar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void withBusy(bill.id, () => onDeleteBill(bill.id))}
                    aria-label={`Excluir conta ${bill.title}`}
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
