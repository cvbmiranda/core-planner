import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BarChart3,
  CalendarCheck2,
  FileUp,
  Plus,
  Receipt,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type {
  CreateFinanceBillRequest,
  CreateFinanceGoalRequest,
  CreateFinanceInvestmentRequest,
  CreateTransactionRequest,
  FinanceAnnualSummary,
  FinanceBill,
  FinanceGoal,
  FinanceInvestment,
  FinanceSummary as FinanceSummaryData,
  Transaction,
  TransactionType,
  UpdateFinanceGoalRequest,
  UpdateFinanceInvestmentRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { EditableCard } from '../../shared/components/EditableCard';
import {
  getCached,
  invalidateCachePrefix,
  setCached,
} from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import {
  formatLocalDatePtBR,
  formatMonthPtBR,
  getActiveTimeZone,
  getLocalTodayKey,
} from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { RecurrencesCard } from '../automation/RecurrencesCard';
import { applyStarterTemplateApi } from '../templates/templates.api';
import { AlertsBanner } from './AlertsBanner';
import { CashflowChart } from './CashflowChart';
import { CashflowProjectionCard } from './CashflowProjectionCard';
import { CategoryBreakdown } from './CategoryBreakdown';
import {
  createFinanceBillApi,
  createFinanceGoalApi,
  createFinanceInvestmentApi,
  createTransactionApi,
  deleteCategoryLimitApi,
  deleteFinanceBillApi,
  deleteFinanceGoalApi,
  deleteFinanceInvestmentApi,
  deleteTransactionApi,
  fetchFinanceAnnual,
  fetchFinanceBills,
  fetchFinanceGoals,
  fetchFinanceInvestments,
  fetchFinanceSummary,
  fetchTransactions,
  formatCentsBRL,
  formatCentsForInput,
  parseCurrencyToCents,
  updateFinanceBillApi,
  updateFinanceGoalApi,
  updateFinanceInvestmentApi,
  updateTransactionApi,
  upsertCategoryLimitApi,
} from './finance.api';
import { FinanceAnnualView } from './FinanceAnnualView';
import { FinanceBillsCard } from './FinanceBillsCard';
import { FinanceGoalsSection } from './FinanceGoalsSection';
import { FinanceImportPanel } from './FinanceImportPanel';
import { FinanceInvestmentsCard } from './FinanceInvestmentsCard';
import { FinanceLimitsCard } from './FinanceLimitsCard';
import { FinanceReportCard } from './FinanceReportCard';
import { FinanceScoreCard } from './FinanceScoreCard';
import { FinanceSummary } from './FinanceSummary';
import { parseQuickTransactionPhrase } from './quickParse';
import { TransactionForm } from './TransactionForm';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';

const ALL_CATEGORIES = [
  'Moradia',
  'Alimentação',
  'Transporte',
  'Saúde',
  'Lazer',
  'Educação',
  'Contas',
  'Salário',
  'Freelance',
  'Investimentos',
  'Outros',
];

type FinanceTab = 'monthly' | 'annual' | 'planning' | 'import';

function getLocalCurrentMonth(): string {
  return getLocalTodayKey().slice(0, 7);
}

interface FinancePageProps {
  token: string;
  onUnauthorized: () => void;
}

export function FinancePage({ token, onUnauthorized }: FinancePageProps) {
  const activeTimeZone = getActiveTimeZone();
  const [activeTab, setActiveTab] = useState<FinanceTab>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(getLocalCurrentMonth);
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    Number(getLocalTodayKey().slice(0, 4))
  );

  const initialCache = getCached<{
    summary: FinanceSummaryData;
    transactions: Transaction[];
    goals: FinanceGoal[];
  }>(`finance:${selectedMonth}:${activeTimeZone}`);

  const [summary, setSummary] = useState<FinanceSummaryData | null>(
    () => initialCache?.summary ?? null
  );
  const [transactions, setTransactions] = useState<Transaction[]>(
    () => initialCache?.transactions ?? []
  );
  const [goals, setGoals] = useState<FinanceGoal[]>(() => initialCache?.goals ?? []);
  const [loading, setLoading] = useState<boolean>(() => initialCache === null);
  const [error, setError] = useState<string | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

  // Annual & planning tab states
  const [annual, setAnnual] = useState<FinanceAnnualSummary | null>(
    () =>
      getCached<FinanceAnnualSummary>(
        `finance:annual:${selectedYear}:${activeTimeZone}`
      ) ?? null
  );
  const [loadingAnnual, setLoadingAnnual] = useState(false);

  const [bills, setBills] = useState<FinanceBill[]>(
    () => getCached<FinanceBill[]>(`finance:bills:${activeTimeZone}`) ?? []
  );
  const [investments, setInvestments] = useState<FinanceInvestment[]>(
    () => getCached<FinanceInvestment[]>('finance:investments') ?? []
  );
  const [projectionVersion, setProjectionVersion] = useState(0);

  // Quick phrase entry state
  const [quickPhrase, setQuickPhrase] = useState('');
  const [quickSubmitting, setQuickSubmitting] = useState(false);
  const parsedQuick = parseQuickTransactionPhrase(quickPhrase);

  // Accessible transaction composer modal state + focus restoration
  const [composerOpen, setComposerOpen] = useState(false);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openComposer = (triggerElement: HTMLButtonElement | null) => {
    lastTriggerRef.current = triggerElement;
    setComposerOpen(true);
  };

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  // Inline transaction edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editType, setEditType] = useState<TransactionType>('expense');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('Outros');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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
    const cacheKey = `finance:${selectedMonth}:${activeTimeZone}`;
    try {
      const [fetchedSummary, fetchedTransactions, fetchedGoals] = await Promise.all([
        fetchFinanceSummary(token, selectedMonth),
        fetchTransactions(token, selectedMonth),
        fetchFinanceGoals(token),
      ]);
      setError(null);
      setSummary(fetchedSummary);
      setTransactions(fetchedTransactions);
      setGoals(fetchedGoals);
      setCached(cacheKey, {
        summary: fetchedSummary,
        transactions: fetchedTransactions,
        goals: fetchedGoals,
      });
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível carregar os dados financeiros.');
    } finally {
      setLoading(false);
    }
  }, [token, selectedMonth, activeTimeZone, handleApiError]);

  const loadAnnualData = useCallback(async () => {
    const cacheKey = `finance:annual:${selectedYear}:${activeTimeZone}`;
    setLoadingAnnual(true);
    try {
      const data = await fetchFinanceAnnual(token, selectedYear);
      setAnnual(data);
      setCached(cacheKey, data);
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível carregar a visão anual.');
    } finally {
      setLoadingAnnual(false);
    }
  }, [token, selectedYear, activeTimeZone, handleApiError]);

  const loadPlanningData = useCallback(async () => {
    try {
      const [fetchedBills, fetchedInvestments] = await Promise.all([
        fetchFinanceBills(token),
        fetchFinanceInvestments(token),
      ]);
      setBills(fetchedBills);
      setInvestments(fetchedInvestments);
      setCached(`finance:bills:${activeTimeZone}`, fetchedBills);
      setCached('finance:investments', fetchedInvestments);
    } catch (err: unknown) {
      handleApiError(err, 'Não foi possível carregar contas e investimentos.');
    }
  }, [token, activeTimeZone, handleApiError]);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `finance:${selectedMonth}:${activeTimeZone}`;

    Promise.all([
      fetchFinanceSummary(token, selectedMonth),
      fetchTransactions(token, selectedMonth),
      fetchFinanceGoals(token),
    ])
      .then(([fetchedSummary, fetchedTransactions, fetchedGoals]) => {
        if (cancelled) return;
        setError(null);
        setSummary(fetchedSummary);
        setTransactions(fetchedTransactions);
        setGoals(fetchedGoals);
        setCached(cacheKey, {
          summary: fetchedSummary,
          transactions: fetchedTransactions,
          goals: fetchedGoals,
        });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar os dados financeiros.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, selectedMonth, activeTimeZone, handleApiError]);

  useEffect(() => {
    if (activeTab !== 'annual') return;
    let cancelled = false;
    const cacheKey = `finance:annual:${selectedYear}:${activeTimeZone}`;

    fetchFinanceAnnual(token, selectedYear)
      .then((data) => {
        if (cancelled) return;
        setAnnual(data);
        setCached(cacheKey, data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar a visão anual.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, token, selectedYear, activeTimeZone, handleApiError]);

  useEffect(() => {
    if (activeTab !== 'planning') return;
    let cancelled = false;

    Promise.all([fetchFinanceBills(token), fetchFinanceInvestments(token)])
      .then(([fetchedBills, fetchedInvestments]) => {
        if (cancelled) return;
        setBills(fetchedBills);
        setInvestments(fetchedInvestments);
        setCached(`finance:bills:${activeTimeZone}`, fetchedBills);
        setCached('finance:investments', fetchedInvestments);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          handleApiError(err, 'Não foi possível carregar contas e investimentos.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, token, activeTimeZone, handleApiError]);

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
    if (activeTab === 'annual') {
      await loadAnnualData();
    }
  };

  const handleQuickPhraseSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (quickSubmitting) return;
    const parsed = parseQuickTransactionPhrase(quickPhrase);
    if (!parsed) {
      setError(
        'Não consegui interpretar a frase. Ex.: "Mercado 85,50", "+Freela 1200" ou "Tênis 300 3x".'
      );
      return;
    }

    setQuickSubmitting(true);
    setError(null);
    try {
      await handleCreateTransaction(parsed);
      setQuickPhrase('');
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao lançar transação rápida.');
    } finally {
      setQuickSubmitting(false);
    }
  };

  const startEdit = (tx: Transaction) => {
    setEditingId(tx.id);
    setEditType(tx.type);
    setEditDescription(tx.description);
    setEditCategory(tx.category);
    setEditAmount(formatCentsForInput(tx.amount_cents));
    setEditDate(tx.occurred_at);
    setError(null);
  };

  const handleSaveEdit = async (event: FormEvent, txId: string) => {
    event.preventDefault();
    const amountCents = parseCurrencyToCents(editAmount);
    if (amountCents === null) {
      setError('Informe um valor válido maior que zero (ex.: 125,50).');
      return;
    }

    const trimmedDescription = editDescription.trim();
    if (!trimmedDescription) {
      setError('Informe uma descrição para a transação.');
      return;
    }

    setSavingEdit(true);
    setError(null);
    try {
      await updateTransactionApi(token, txId, {
        type: editType,
        description: trimmedDescription,
        category: editCategory,
        amount_cents: amountCents,
        occurred_at: editDate,
      });
      setEditingId(null);
      invalidateCachePrefix('finance:');
      invalidateCachePrefix('dashboard:');
      await loadData();
    } catch (err: unknown) {
      handleApiError(err, 'Erro ao atualizar transação.');
    } finally {
      setSavingEdit(false);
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

  const handleSaveLimit = async (payload: UpsertFinanceCategoryLimitRequest) => {
    await upsertCategoryLimitApi(token, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadData();
  };

  const handleDeleteLimit = async (limitId: string) => {
    await deleteCategoryLimitApi(token, limitId);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadData();
  };

  const handleApplyLimitsTemplate = async () => {
    await applyStarterTemplateApi(token, 'finance-limits-starter');
    await loadData();
  };

  const handleCreateGoal = async (payload: CreateFinanceGoalRequest) => {
    await createFinanceGoalApi(token, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadData();
  };

  const handleUpdateGoal = async (goalId: string, payload: UpdateFinanceGoalRequest) => {
    await updateFinanceGoalApi(token, goalId, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadData();
  };

  const handleDeleteGoal = async (goalId: string) => {
    await deleteFinanceGoalApi(token, goalId);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadData();
  };

  const handleCreateBill = async (payload: CreateFinanceBillRequest) => {
    await createFinanceBillApi(token, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const handleToggleBillPaid = async (bill: FinanceBill) => {
    await updateFinanceBillApi(token, bill.id, { paid: bill.paid_at === null });
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const handleDeleteBill = async (billId: string) => {
    await deleteFinanceBillApi(token, billId);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const handleCreateInvestment = async (payload: CreateFinanceInvestmentRequest) => {
    await createFinanceInvestmentApi(token, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const handleUpdateInvestment = async (
    investmentId: string,
    payload: UpdateFinanceInvestmentRequest
  ) => {
    await updateFinanceInvestmentApi(token, investmentId, payload);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const handleDeleteInvestment = async (investmentId: string) => {
    await deleteFinanceInvestmentApi(token, investmentId);
    invalidateCachePrefix('finance:');
    invalidateCachePrefix('dashboard:');
    await loadPlanningData();
  };

  const FinanceIcon = MODULE_THEMES.finances.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.finances.iconPill}`}
          >
            <FinanceIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">Finanças</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${MODULE_THEMES.finances.badge}`}
              >
                {formatMonthPtBR(selectedMonth)}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Receitas, despesas, categorias, metas, visão anual e contas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'monthly' && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Mês:</span>
              <AppDatePicker
                mode="month"
                value={selectedMonth}
                onChange={(event) => {
                  if (event.target.value) {
                    setSelectedMonth(event.target.value);
                  }
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
          )}

          <button
            type="button"
            onClick={(event) => openComposer(event.currentTarget)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Nova transação
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Visões de Finanças"
        className="flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'monthly'}
          onClick={() => setActiveTab('monthly')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'monthly'
              ? 'bg-sky-600 text-white dark:bg-sky-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} />
          Mensal
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'annual'}
          onClick={() => setActiveTab('annual')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'annual'
              ? 'bg-sky-600 text-white dark:bg-sky-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} />
          Anual
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'planning'}
          onClick={() => setActiveTab('planning')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'planning'
              ? 'bg-sky-600 text-white dark:bg-sky-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <CalendarCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
          Contas &amp; Investimentos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'import'}
          onClick={() => setActiveTab('import')}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === 'import'
              ? 'bg-sky-600 text-white dark:bg-sky-500'
              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <FileUp className="h-3.5 w-3.5" strokeWidth={1.75} />
          Importar &amp; Relatórios
        </button>
      </div>

      {/* Entrada rápida por frase */}
      <form
        onSubmit={handleQuickPhraseSubmit}
        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Sparkles
              className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={quickPhrase}
              onChange={(event) => setQuickPhrase(event.target.value)}
              placeholder='Lançamento rápido: "Mercado 85,50", "+Freela 1200" ou "Tênis 300 3x"'
              aria-label="Lançamento rápido por frase"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <button
            type="submit"
            disabled={quickSubmitting || !parsedQuick}
            className="shrink-0 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-40 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            {quickSubmitting ? 'Lançando...' : 'Lançar'}
          </button>
        </div>
        {parsedQuick && (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span
              className={`font-semibold ${
                parsedQuick.type === 'income'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {parsedQuick.type === 'income' ? 'Receita' : 'Despesa'}
            </span>
            <span>• {parsedQuick.description}</span>
            <span>• {parsedQuick.category}</span>
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              • {formatCentsBRL(parsedQuick.amount_cents)}
            </span>
            {parsedQuick.installments && <span>• {parsedQuick.installments}x</span>}
            <span>• {formatLocalDatePtBR(parsedQuick.occurred_at)}</span>
          </p>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {activeTab === 'annual' ? (
        <FinanceAnnualView
          year={selectedYear}
          annual={annual}
          loading={loadingAnnual}
          onChangeYear={setSelectedYear}
        />
      ) : activeTab === 'planning' ? (
        <div className="space-y-4">
          <CashflowProjectionCard
            token={token}
            refreshTrigger={projectionVersion}
            onOpenImport={() => setActiveTab('import')}
            onUnauthorized={onUnauthorized}
          />
          <RecurrencesCard
            token={token}
            mode="finance"
            targetMonth={selectedMonth}
            onGenerated={() => {
              setProjectionVersion((v) => v + 1);
              void loadData();
            }}
            onUnauthorized={onUnauthorized}
          />
          <FinanceBillsCard
            bills={bills}
            onCreateBill={async (payload) => {
              await handleCreateBill(payload);
              setProjectionVersion((v) => v + 1);
            }}
            onTogglePaid={async (bill) => {
              await handleToggleBillPaid(bill);
              setProjectionVersion((v) => v + 1);
            }}
            onReconcileBill={async (bill) => {
              await createTransactionApi(token, {
                type: bill.kind === 'receivable' ? 'income' : 'expense',
                category: bill.category,
                description: bill.title,
                amount_cents: bill.amount_cents,
                occurred_at: getLocalTodayKey(),
              });
              await handleToggleBillPaid(bill);
              invalidateCachePrefix('finance:');
              invalidateCachePrefix('dashboard:');
              setProjectionVersion((v) => v + 1);
              await loadData();
            }}
            onDeleteBill={async (billId) => {
              await handleDeleteBill(billId);
              setProjectionVersion((v) => v + 1);
            }}
          />
          <FinanceInvestmentsCard
            investments={investments}
            onCreateInvestment={handleCreateInvestment}
            onUpdateInvestment={handleUpdateInvestment}
            onDeleteInvestment={handleDeleteInvestment}
          />
        </div>
      ) : activeTab === 'import' ? (
        <div className="space-y-4">
          <FinanceImportPanel
            token={token}
            onImported={loadData}
            onUnauthorized={onUnauthorized}
          />
          <FinanceReportCard token={token} onUnauthorized={onUnauthorized} />
        </div>
      ) : loading && !summary ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Carregando painel financeiro...
        </div>
      ) : (
        <>
          {summary && <AlertsBanner alerts={summary.alerts} />}
          {summary && <FinanceSummary summary={summary} />}
          {summary && (
            <FinanceScoreCard score={summary.score} forecast={summary.forecast} />
          )}
          {summary && <CashflowChart series={summary.monthly_series} />}
          {summary && (
            <CategoryBreakdown
              items={summary.by_category}
              totalExpenseCents={summary.expense_cents}
            />
          )}
          {summary && (
            <FinanceLimitsCard
              limits={summary.limits}
              byCategory={summary.by_category}
              onSaveLimit={handleSaveLimit}
              onDeleteLimit={handleDeleteLimit}
              onApplyTemplate={handleApplyLimitsTemplate}
            />
          )}
          <FinanceGoalsSection
            token={token}
            goals={goals}
            onCreateGoal={handleCreateGoal}
            onUpdateGoal={handleUpdateGoal}
            onDeleteGoal={handleDeleteGoal}
          />

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
                >
                  <Receipt className="h-4 w-4" strokeWidth={1.75} />
                </span>
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Transações — {formatMonthPtBR(selectedMonth)}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {transactions.length === 1
                      ? '1 lançamento no período'
                      : `${transactions.length} lançamentos no período`}
                  </p>
                </div>
              </div>
            </div>

            {transactions.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-800">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Nenhuma transação registrada em {formatMonthPtBR(selectedMonth)}
                </p>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Lance suas receitas e despesas do mês para acompanhar saldo, categorias
                  e evolução do patrimônio.
                </p>
                <button
                  type="button"
                  onClick={(event) => openComposer(event.currentTarget)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 dark:bg-sky-500 dark:hover:bg-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  Nova transação
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {transactions.map((tx) =>
                  editingId === tx.id ? (
                    <form
                      key={tx.id}
                      onSubmit={(event) => void handleSaveEdit(event, tx.id)}
                      className="space-y-3 rounded-xl border border-sky-300 bg-sky-50/40 p-3.5 dark:border-sky-800 dark:bg-sky-950/30"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <AppSelect
                          value={editType}
                          onChange={(event) =>
                            setEditType(event.target.value as TransactionType)
                          }
                          aria-label="Tipo da transação"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          <option value="expense">Despesa</option>
                          <option value="income">Receita</option>
                        </AppSelect>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editDescription}
                          onChange={(event) => setEditDescription(event.target.value)}
                          placeholder="Descrição"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          value={editAmount}
                          onChange={(event) => setEditAmount(event.target.value)}
                          placeholder="0,00"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <AppSelect
                          value={editCategory}
                          onChange={(event) => setEditCategory(event.target.value)}
                          aria-label="Categoria"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </AppSelect>
                        <AppDatePicker
                          required
                          value={editDate}
                          onChange={(event) => {
                            if (event.target.value) setEditDate(event.target.value);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="rounded-md bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500"
                        >
                          {savingEdit ? 'Salvando...' : 'Salvar'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <EditableCard
                      key={tx.id}
                      title={tx.description}
                      subtitle={
                        tx.installment_number && tx.installment_total
                          ? `${formatLocalDatePtBR(tx.occurred_at)} • Parcela ${tx.installment_number}/${tx.installment_total}`
                          : formatLocalDatePtBR(tx.occurred_at)
                      }
                      badge={tx.category}
                      value={`${tx.type === 'income' ? '+' : '-'} ${formatCentsBRL(tx.amount_cents)}`}
                      valueClassName={
                        tx.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                      disabled={deletingIds.has(tx.id)}
                      onEdit={() => startEdit(tx)}
                      onDelete={() => handleDeleteTransaction(tx)}
                    />
                  )
                )}
              </div>
            )}
          </section>
        </>
      )}

      {composerOpen && (
        <TransactionForm onClose={closeComposer} onSubmit={handleCreateTransaction} />
      )}
    </div>
  );
}
