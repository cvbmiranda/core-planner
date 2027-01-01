import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2, TrendingUp } from 'lucide-react';
import type {
  CreateFinanceInvestmentRequest,
  FinanceInvestment,
  UpdateFinanceInvestmentRequest,
} from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatCentsBRL, formatCentsForInput, parseCurrencyToCents } from './finance.api';
import { AppSelect } from '../../shared/components/AppSelect';

interface FinanceInvestmentsCardProps {
  investments: FinanceInvestment[];
  onCreateInvestment: (payload: CreateFinanceInvestmentRequest) => Promise<void>;
  onUpdateInvestment: (
    investmentId: string,
    payload: UpdateFinanceInvestmentRequest
  ) => Promise<void>;
  onDeleteInvestment: (investmentId: string) => Promise<void>;
}

const ASSET_TYPES = ['Renda Fixa', 'Tesouro Direto', 'Ações', 'FIIs', 'Cripto', 'Outro'];

export function FinanceInvestmentsCard({
  investments,
  onCreateInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
}: FinanceInvestmentsCardProps) {
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState('Renda Fixa');
  const [investedInput, setInvestedInput] = useState('');
  const [currentInput, setCurrentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCurrentInput, setEditCurrentInput] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const totalInvested = investments.reduce((acc, item) => acc + item.invested_cents, 0);
  const totalCurrent = investments.reduce((acc, item) => acc + item.current_cents, 0);
  const totalReturnPct =
    totalInvested > 0
      ? Math.round(((totalCurrent - totalInvested) / totalInvested) * 1000) / 10
      : null;

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const trimmed = name.trim();
    const investedCents = parseCurrencyToCents(investedInput);
    const currentCents = currentInput.trim()
      ? parseCurrencyToCents(currentInput)
      : investedCents;

    if (!trimmed) {
      setError('Informe o nome do investimento.');
      return;
    }
    if (investedCents === null || currentCents === null) {
      setError('Informe valores válidos maiores que zero.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreateInvestment({
        name: trimmed,
        category: assetType,
        invested_cents: investedCents,
        current_cents: currentCents,
      });
      setName('');
      setInvestedInput('');
      setCurrentInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar investimento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCurrent = async (event: FormEvent, investmentId: string) => {
    event.preventDefault();
    if (savingEdit) return;
    const parsed = parseCurrencyToCents(editCurrentInput);
    if (parsed === null) {
      setError('Informe um valor atual válido.');
      return;
    }

    setSavingEdit(true);
    setError(null);
    try {
      await onUpdateInvestment(investmentId, { current_cents: parsed });
      setEditingId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar valor.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (investmentId: string) => {
    setDeletingIds((prev) => new Set(prev).add(investmentId));
    setError(null);
    try {
      await onDeleteInvestment(investmentId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao remover investimento.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(investmentId);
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
            <TrendingUp className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Investimentos Simples
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Acompanhe capital aplicado, valor atual e rentabilidade.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Atual: {formatCentsBRL(totalCurrent)}
          </span>
          {totalReturnPct !== null && (
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold tabular-nums ${
                totalReturnPct >= 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {totalReturnPct >= 0 ? '+' : ''}
              {totalReturnPct}%
            </span>
          )}
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Tesouro Selic 2029"
          aria-label="Nome do ativo"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={assetType}
          onChange={(event) => setAssetType(event.target.value)}
          aria-label="Tipo de ativo"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          {ASSET_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </AppSelect>
        <input
          type="text"
          inputMode="decimal"
          required
          value={investedInput}
          onChange={(event) => setInvestedInput(event.target.value)}
          placeholder="Aplicado (R$)"
          aria-label="Valor aplicado"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <input
          type="text"
          inputMode="decimal"
          value={currentInput}
          onChange={(event) => setCurrentInput(event.target.value)}
          placeholder="Atual (opc.)"
          aria-label="Valor atual opcional"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50 sm:col-span-2 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          {submitting ? 'Salvando...' : 'Adicionar'}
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

      {investments.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhum investimento cadastrado ainda.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
          {investments.map((item) => {
            const pct =
              item.invested_cents > 0
                ? Math.round(
                    ((item.current_cents - item.invested_cents) / item.invested_cents) *
                      1000
                  ) / 10
                : null;
            const isEditing = editingId === item.id;

            return (
              <li key={item.id} className="space-y-2 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category} • Aplicado: {formatCentsBRL(item.invested_cents)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCentsBRL(item.current_cents)}
                      </p>
                      {pct !== null && (
                        <p
                          className={`text-[11px] font-semibold tabular-nums ${
                            pct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {pct >= 0 ? '+' : ''}
                          {pct}%
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(isEditing ? null : item.id);
                        setEditCurrentInput(formatCentsForInput(item.current_cents));
                        setError(null);
                      }}
                      aria-label={`Atualizar valor atual de ${item.name}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      disabled={deletingIds.has(item.id)}
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Excluir investimento ${item.name}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={(event) => void handleSaveCurrent(event, item.id)}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={editCurrentInput}
                      onChange={(event) => setEditCurrentInput(event.target.value)}
                      placeholder="Novo valor atual (R$)"
                      aria-label={`Novo valor atual de ${item.name}`}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs tabular-nums focus:border-sky-500 focus:outline-none sm:max-w-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500"
                    >
                      {savingEdit ? 'Salvando...' : 'Atualizar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancelar
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
