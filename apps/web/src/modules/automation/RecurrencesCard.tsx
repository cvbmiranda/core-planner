import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pause, Play, Plus, RefreshCw, Repeat, Trash2 } from 'lucide-react';
import type {
  RecurrenceFrequency,
  RecurrenceKind,
  RecurrenceRule,
} from '@core-planner/shared-types';
import { getCached, setCached } from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { getLocalTodayKey, WEEKDAYS } from '../../shared/utils/date';
import { formatCentsBRL, parseCurrencyToCents } from '../finance/finance.api';
import { ApiError } from '../habits/habits.api';
import {
  createRecurrenceRuleApi,
  deleteRecurrenceRuleApi,
  fetchRecurrenceRules,
  generateRecurrencesApi,
  updateRecurrenceRuleApi,
} from './automation.api';
import { AppSelect } from '../../shared/components/AppSelect';

interface RecurrencesCardProps {
  token: string;
  mode: 'finance' | 'shopping';
  activeShoppingListId?: string | null;
  targetMonth?: string;
  onGenerated?: () => Promise<void> | void;
  onUnauthorized: () => void;
}

const FINANCE_CATEGORIES = [
  'Moradia',
  'Contas',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Educação',
  'Salário',
  'Freelance',
  'Outros',
];

const SHOPPING_CATEGORIES = [
  'Hortifruti',
  'Mercearia',
  'Laticínios',
  'Limpeza',
  'Higiene',
  'Outros',
];

export function RecurrencesCard({
  token,
  mode,
  activeShoppingListId,
  targetMonth,
  onGenerated,
  onUnauthorized,
}: RecurrencesCardProps) {
  const cacheKey = 'automation:recurrences';
  const [rules, setRules] = useState<RecurrenceRule[]>(
    () => getCached<RecurrenceRule[]>(cacheKey) ?? []
  );
  const [kind, setKind] = useState<RecurrenceKind>(
    mode === 'finance' ? 'finance_expense' : 'shopping_item'
  );
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(
    mode === 'finance' ? FINANCE_CATEGORIES[0] : SHOPPING_CATEGORIES[0]
  );
  const [amountInput, setAmountInput] = useState('');
  const [quantityInput, setQuantityInput] = useState('1');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState('5');
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    try {
      const loaded = await fetchRecurrenceRules(token);
      setCached(cacheKey, loaded);
      setRules(loaded);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao carregar recorrências.');
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    fetchRecurrenceRules(token)
      .then((loaded) => {
        if (cancelled) return;
        setCached(cacheKey, loaded);
        setRules(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar recorrências.');
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const filteredRules = rules.filter((r) =>
    mode === 'finance'
      ? r.kind === 'finance_income' || r.kind === 'finance_expense'
      : r.kind === 'shopping_item'
  );

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe um título.');
      return;
    }

    let amountCents: number | null = null;
    if (mode === 'finance') {
      amountCents = parseCurrencyToCents(amountInput);
      if (amountCents === null) {
        setError('Informe um valor válido maior que zero.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await createRecurrenceRuleApi(token, {
        kind: mode === 'finance' ? kind : 'shopping_item',
        title: trimmed,
        category,
        amount_cents: mode === 'finance' ? amountCents : null,
        quantity: mode === 'shopping' ? quantityInput.trim() || '1' : null,
        shopping_list_id: mode === 'shopping' ? (activeShoppingListId ?? null) : null,
        frequency,
        day_of_week: frequency === 'weekly' ? Number(dayOfWeek) : null,
        day_of_month: frequency === 'monthly' ? Number(dayOfMonth) : null,
        start_date: getLocalTodayKey(),
      });
      setTitle('');
      setAmountInput('');
      await loadRules();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao criar recorrência.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await generateRecurrencesApi(token, targetMonth);
      const created =
        mode === 'finance' ? res.createdTransactions : res.createdShoppingItems;
      setFeedback(
        created > 0
          ? `${created} ocorrência(s) gerada(s) para ${res.month}.`
          : `Nenhuma nova ocorrência pendente em ${res.month} (${res.skippedCount} já gerada(s)).`
      );
      if (onGenerated) {
        await onGenerated();
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao gerar ocorrências.');
    } finally {
      setGenerating(false);
    }
  };

  const withBusy = async (ruleId: string, action: () => Promise<void>) => {
    setBusyIds((prev) => new Set(prev).add(ruleId));
    setError(null);
    try {
      await action();
      await loadRules();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar recorrência.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(ruleId);
        return next;
      });
    }
  };

  const theme = mode === 'finance' ? MODULE_THEMES.finances : MODULE_THEMES.shopping;
  const accentBtn =
    mode === 'finance'
      ? 'bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400'
      : 'bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400';

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${theme.iconPill}`}
          >
            <Repeat className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">
              {mode === 'finance' ? 'Recorrências Financeiras' : 'Compras Recorrentes'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {mode === 'finance'
                ? 'Salário, aluguel e contas fixas com geração idempotente por mês.'
                : 'Itens essenciais que voltam automaticamente para sua lista.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={generating || filteredRules.length === 0}
          onClick={() => void handleGenerate()}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-40 ${accentBtn}`}
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
          {generating ? 'Gerando...' : 'Gerar do mês'}
        </button>
      </div>

      <form
        onSubmit={handleCreate}
        className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        {mode === 'finance' && (
          <AppSelect
            value={kind}
            onChange={(event) => setKind(event.target.value as RecurrenceKind)}
            aria-label="Tipo de recorrência financeira"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="finance_expense">Despesa</option>
            <option value="finance_income">Receita</option>
          </AppSelect>
        )}

        <input
          type="text"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={mode === 'finance' ? 'Ex.: Aluguel' : 'Ex.: Café em pó'}
          aria-label="Título da recorrência"
          className={`rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none dark:border-slate-700 dark:bg-slate-800 ${
            mode === 'finance' ? 'sm:col-span-3' : 'sm:col-span-4'
          }`}
        />

        <AppSelect
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          aria-label="Categoria da recorrência"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          {(mode === 'finance' ? FINANCE_CATEGORIES : SHOPPING_CATEGORIES).map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </AppSelect>

        {mode === 'finance' ? (
          <input
            type="text"
            inputMode="decimal"
            required
            value={amountInput}
            onChange={(event) => setAmountInput(event.target.value)}
            placeholder="Valor (R$)"
            aria-label="Valor recorrente em reais"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          />
        ) : (
          <input
            type="text"
            maxLength={40}
            value={quantityInput}
            onChange={(event) => setQuantityInput(event.target.value)}
            placeholder="Qtd (ex.: 2 un)"
            aria-label="Quantidade recorrente"
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
          />
        )}

        <AppSelect
          value={frequency}
          onChange={(event) => setFrequency(event.target.value as RecurrenceFrequency)}
          aria-label="Frequência"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="monthly">Mensal</option>
          <option value="weekly">Semanal</option>
          <option value="daily">Diária</option>
        </AppSelect>

        {frequency === 'monthly' && (
          <input
            type="number"
            min={1}
            max={31}
            value={dayOfMonth}
            onChange={(event) => setDayOfMonth(event.target.value)}
            aria-label="Dia do mês"
            title="Dia do mês (ajustado automaticamente em meses curtos)"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs tabular-nums focus:outline-none sm:col-span-1 dark:border-slate-700 dark:bg-slate-800"
          />
        )}

        {frequency === 'weekly' && (
          <AppSelect
            value={dayOfWeek}
            onChange={(event) => setDayOfWeek(event.target.value)}
            aria-label="Dia da semana"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs focus:outline-none sm:col-span-1 dark:border-slate-700 dark:bg-slate-800"
          >
            {WEEKDAYS.map((day) => (
              <option key={day.index} value={day.index}>
                {day.short}
              </option>
            ))}
          </AppSelect>
        )}

        <div className="flex justify-end sm:col-span-12">
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-colors disabled:opacity-50 ${accentBtn}`}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            {submitting ? 'Salvando...' : 'Adicionar recorrência'}
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {feedback && (
        <p
          role="status"
          className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {feedback}
        </p>
      )}

      {filteredRules.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhuma recorrência cadastrada ainda.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredRules.map((rule) => {
            const busy = busyIds.has(rule.id);
            const freqLabel =
              rule.frequency === 'monthly'
                ? `Todo dia ${rule.day_of_month ?? 1}`
                : rule.frequency === 'weekly'
                  ? `Semanal (${WEEKDAYS.find((d) => d.index === rule.day_of_week)?.short ?? 'Seg'})`
                  : 'Diária';

            return (
              <li
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`truncate text-sm font-medium ${
                        rule.active
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 line-through dark:text-slate-500'
                      }`}
                    >
                      {rule.title}
                    </p>
                    {!rule.active && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        Pausada
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rule.category} • {freqLabel}
                    {rule.quantity ? ` • Qtd: ${rule.quantity}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {rule.amount_cents !== null && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        rule.kind === 'finance_income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {rule.kind === 'finance_income' ? '+' : '-'}{' '}
                      {formatCentsBRL(rule.amount_cents)}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void withBusy(rule.id, async () => {
                        await updateRecurrenceRuleApi(token, rule.id, {
                          active: !rule.active,
                        });
                      })
                    }
                    aria-label={
                      rule.active ? `Pausar ${rule.title}` : `Reativar ${rule.title}`
                    }
                    className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {rule.active ? (
                      <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void withBusy(rule.id, async () => {
                        await deleteRecurrenceRuleApi(token, rule.id);
                      })
                    }
                    aria-label={`Excluir ${rule.title}`}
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
