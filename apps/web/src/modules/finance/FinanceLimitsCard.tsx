import { useState, type FormEvent } from 'react';
import { ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import type {
  CategoryBreakdownItem,
  FinanceCategoryLimit,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatCentsBRL, parseCurrencyToCents } from './finance.api';
import { AppSelect } from '../../shared/components/AppSelect';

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

interface FinanceLimitsCardProps {
  limits: FinanceCategoryLimit[];
  byCategory: CategoryBreakdownItem[];
  onSaveLimit: (payload: UpsertFinanceCategoryLimitRequest) => Promise<void>;
  onDeleteLimit: (limitId: string) => Promise<void>;
  onApplyTemplate?: () => Promise<void>;
}

export function FinanceLimitsCard({
  limits,
  byCategory,
  onSaveLimit,
  onDeleteLimit,
  onApplyTemplate,
}: FinanceLimitsCardProps) {
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [limitInput, setLimitInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const spentByCategory = new Map<string, number>();
  for (const item of byCategory) {
    spentByCategory.set(item.category, item.amount_cents);
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const cents = parseCurrencyToCents(limitInput);
    if (cents === null) {
      setError('Informe um limite válido maior que zero (ex.: 800,00).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveLimit({ category, monthly_limit_cents: cents });
      setLimitInput('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar limite.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (limitId: string) => {
    setDeletingIds((prev) => new Set(prev).add(limitId));
    setError(null);
    try {
      await onDeleteLimit(limitId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao remover limite.');
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(limitId);
        return next;
      });
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
        >
          <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight">
            Limites por Categoria
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Defina tetos mensais para acompanhar gastos e alimentar o score financeiro.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12"
      >
        <AppSelect
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Categoria do limite"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none sm:col-span-5 dark:border-slate-700 dark:bg-slate-800"
        >
          {EXPENSE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </AppSelect>

        <input
          type="text"
          inputMode="decimal"
          required
          value={limitInput}
          onChange={(event) => setLimitInput(event.target.value)}
          placeholder="Teto mensal (ex.: 800,00)"
          aria-label="Valor limite mensal em reais"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:border-sky-500 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
        />

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 sm:col-span-3 dark:bg-sky-500 dark:hover:bg-sky-400"
        >
          {saving ? 'Salvando...' : 'Salvar limite'}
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

      {limits.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nenhum limite configurado ainda. Escolha uma categoria acima ou aplique tetos
            iniciais prontos.
          </p>
          {onApplyTemplate && (
            <button
              type="button"
              disabled={applyingTemplate}
              onClick={async () => {
                if (applyingTemplate) return;
                setApplyingTemplate(true);
                setError(null);
                try {
                  await onApplyTemplate();
                } catch (err: unknown) {
                  setError(
                    err instanceof Error ? err.message : 'Erro ao aplicar limites modelo.'
                  );
                } finally {
                  setApplyingTemplate(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100 disabled:opacity-50 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-950"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              {applyingTemplate ? 'Aplicando...' : 'Aplicar limites modelo'}
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {limits.map((limit) => {
            const spent = spentByCategory.get(limit.category) ?? 0;
            const pct =
              limit.monthly_limit_cents > 0
                ? Math.round((spent / limit.monthly_limit_cents) * 100)
                : 0;
            const exceeded = spent > limit.monthly_limit_cents;
            const nearLimit = !exceeded && pct >= 80;
            const barClass = exceeded
              ? 'bg-rose-600 dark:bg-rose-500'
              : nearLimit
                ? 'bg-amber-500 dark:bg-amber-400'
                : 'bg-sky-600 dark:bg-sky-500';

            return (
              <div
                key={limit.id}
                className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800/80 dark:bg-slate-950/30"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {limit.category}
                    </span>
                    {exceeded && (
                      <span className="shrink-0 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        Excedido ({pct}%)
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-slate-600 dark:text-slate-400">
                      {formatCentsBRL(spent)} /{' '}
                      {formatCentsBRL(limit.monthly_limit_cents)}
                    </span>
                    <button
                      type="button"
                      disabled={deletingIds.has(limit.id)}
                      onClick={() => void handleDelete(limit.id)}
                      aria-label={`Remover limite de ${limit.category}`}
                      className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
                <ProgressBar
                  completed={Math.min(spent, limit.monthly_limit_cents)}
                  total={limit.monthly_limit_cents}
                  label={`Uso do limite de ${limit.category}`}
                  valueLabel={`${formatCentsBRL(spent)} / ${formatCentsBRL(limit.monthly_limit_cents)} (${pct}%)`}
                  barClassName={barClass}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
