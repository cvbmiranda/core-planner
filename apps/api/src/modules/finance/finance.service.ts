import type {
  CashflowProjectionMonth,
  CategoryBreakdownItem,
  CreateFinanceBillRequest,
  CreateFinanceGoalRequest,
  CreateFinanceInvestmentRequest,
  CreateTransactionRequest,
  FinanceAlert,
  FinanceAnnualMonthPoint,
  FinanceAnnualSummary,
  FinanceBill,
  FinanceCashflowProjection,
  FinanceCategoryLimit,
  FinanceForecast,
  FinanceGoal,
  FinanceGoalEntry,
  FinanceInvestment,
  FinanceScore,
  FinanceSummary,
  MonthlyCashflowPoint,
  Transaction,
  TransactionType,
  UpdateFinanceBillRequest,
  UpdateFinanceGoalRequest,
  UpdateFinanceInvestmentRequest,
  UpdateTransactionRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { findRecurrenceRulesByUser } from '../automation/automation.repository.js';
import { computeOccurrenceDatesInRange } from '../automation/automation.service.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createFinanceBillForUser,
  createFinanceGoalForUser,
  createFinanceInvestmentForUser,
  deleteCategoryLimitForUser,
  deleteFinanceBillForUser,
  deleteFinanceGoalForUser,
  deleteFinanceInvestmentForUser,
  findCategoryLimitsByUser,
  findFinanceBillsByUser,
  findFinanceGoalsByUser,
  findFinanceInvestmentsByUser,
  findGoalEntriesByGoalForUser,
  getUserTimeZone,
  InsufficientGoalBalanceError,
  updateFinanceBillForUser,
  updateFinanceGoalForUser,
  updateFinanceInvestmentForUser,
  upsertCategoryLimitForUser,
} from './finance-planning.repository.js';
import {
  createInstallmentTransactionsForUser,
  createTransactionForUser,
  deleteTransactionForUser,
  findTransactionsByUser,
  getCategoryExpenses,
  getCumulativeNetWorthBefore,
  getMonthlyAggregates,
  updateTransactionForUser,
} from './finance.repository.js';

export class FinanceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'FinanceError';
  }
}

const MONTH_REGEX = /^(\d{4})-(\d{2})$/;
const CATEGORY_CONCENTRATION_THRESHOLD = 35;
const LOW_SAVINGS_RATE_THRESHOLD = 0.1;

function parseMonth(monthStr?: string): { year: number; month: number; key: string } {
  if (!monthStr) {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    return {
      year,
      month,
      key: `${year}-${String(month).padStart(2, '0')}`,
    };
  }

  const match = MONTH_REGEX.exec(monthStr);
  if (!match) {
    throw new FinanceError(400, 'Invalid "month" parameter. Expected YYYY-MM.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new FinanceError(
      400,
      'Invalid "month" parameter. Expected month between 01 and 12.'
    );
  }

  return { year, month, key: `${year}-${String(month).padStart(2, '0')}` };
}

function shiftMonth(
  year: number,
  month: number,
  deltaMonths: number
): {
  year: number;
  month: number;
  key: string;
} {
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return {
    year: nextYear,
    month: nextMonth,
    key: `${nextYear}-${String(nextMonth).padStart(2, '0')}`,
  };
}

function getMonthBounds(
  year: number,
  month: number
): {
  startDate: string;
  endExclusive: string;
} {
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const next = shiftMonth(year, month, 1);
  const endExclusive = `${next.key}-01`;
  return { startDate, endExclusive };
}

function buildAlerts(
  incomeCents: number,
  expenseCents: number,
  byCategory: CategoryBreakdownItem[]
): FinanceAlert[] {
  const alerts: FinanceAlert[] = [];

  if (expenseCents > 0 && expenseCents > incomeCents) {
    const deficitCents = expenseCents - incomeCents;
    alerts.push({
      code: 'EXPENSE_EXCEEDS_INCOME',
      severity: 'danger',
      message: `Seus gastos no mês superam a receita em R$ ${(deficitCents / 100).toFixed(2).replace('.', ',')}.`,
    });
  } else if (incomeCents > 0) {
    const savingsRate = (incomeCents - expenseCents) / incomeCents;
    if (savingsRate < LOW_SAVINGS_RATE_THRESHOLD) {
      alerts.push({
        code: 'LOW_SAVINGS_RATE',
        severity: 'info',
        message: `Taxa de poupança do mês está em ${Math.round(savingsRate * 100)}% (abaixo de 10%).`,
      });
    }
  }

  for (const item of byCategory) {
    if (
      item.limit_cents !== null &&
      item.limit_cents !== undefined &&
      item.limit_cents > 0 &&
      item.amount_cents > item.limit_cents
    ) {
      const overCents = item.amount_cents - item.limit_cents;
      alerts.push({
        code: 'CATEGORY_LIMIT_EXCEEDED',
        severity: 'danger',
        category: item.category,
        message: `A categoria "${item.category}" ultrapassou o limite mensal em R$ ${(overCents / 100).toFixed(2).replace('.', ',')}.`,
      });
    } else if (item.percentage >= CATEGORY_CONCENTRATION_THRESHOLD) {
      alerts.push({
        code: 'CATEGORY_CONCENTRATION',
        severity: 'warning',
        category: item.category,
        message: `A categoria "${item.category}" concentra ${item.percentage}% das despesas do mês.`,
      });
    }
  }

  return alerts;
}

export function getTodayPartsInTimeZone(
  timeZone: string,
  referenceDate: Date = new Date()
): {
  year: number;
  month: number;
  day: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(referenceDate);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  } catch {
    // Fallback to UTC/server clock
  }
  return {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
    day: referenceDate.getDate(),
  };
}

export function computeFinanceForecast(
  targetYear: number,
  targetMonth: number,
  incomeCents: number,
  expenseCents: number,
  timeZone: string,
  referenceDate: Date = new Date()
): FinanceForecast {
  const daysInMonth = Math.max(1, new Date(targetYear, targetMonth, 0).getDate());
  const today = getTodayPartsInTimeZone(timeZone, referenceDate);
  const targetOrd = targetYear * 12 + targetMonth;
  const todayOrd = today.year * 12 + today.month;

  const isCurrentMonth = targetOrd === todayOrd;
  let daysElapsed: number;
  if (targetOrd < todayOrd) {
    daysElapsed = daysInMonth;
  } else if (targetOrd > todayOrd) {
    daysElapsed = 0;
  } else {
    daysElapsed = Math.min(daysInMonth, Math.max(1, today.day));
  }

  const dailyExpenseAvgCents =
    daysElapsed > 0 ? Math.round(expenseCents / daysElapsed) : 0;
  const projectedExpenseCents =
    isCurrentMonth && daysElapsed > 0
      ? Math.round((expenseCents / daysElapsed) * daysInMonth)
      : expenseCents;
  const projectedBalanceCents = incomeCents - projectedExpenseCents;

  const remainingDaysInMonth = isCurrentMonth
    ? Math.max(1, daysInMonth - daysElapsed + 1)
    : targetOrd > todayOrd
      ? daysInMonth
      : 0;
  const balanceCents = incomeCents - expenseCents;
  const safeToSpendDailyCents =
    remainingDaysInMonth > 0
      ? Math.floor(Math.max(0, balanceCents) / remainingDaysInMonth)
      : 0;

  return {
    days_elapsed: daysElapsed,
    days_in_month: daysInMonth,
    remaining_days_in_month: remainingDaysInMonth,
    daily_expense_avg_cents: dailyExpenseAvgCents,
    projected_expense_cents: projectedExpenseCents,
    projected_balance_cents: projectedBalanceCents,
    safe_to_spend_daily_cents: safeToSpendDailyCents,
    is_current_month: isCurrentMonth,
  };
}

export function computeFinanceScore(
  incomeCents: number,
  expenseCents: number,
  limits: FinanceCategoryLimit[],
  expenseByCategory: Map<string, number>
): FinanceScore {
  const limitsTotalCount = limits.length;
  const limitsWithinCount = limits.filter(
    (limit) => (expenseByCategory.get(limit.category) ?? 0) <= limit.monthly_limit_cents
  ).length;

  if (incomeCents === 0 && expenseCents === 0) {
    return {
      value: null,
      level: 'no_data',
      savings_rate_pct: null,
      limits_within_count: limitsWithinCount,
      limits_total_count: limitsTotalCount,
    };
  }

  const savingsRatePct =
    incomeCents > 0
      ? Math.round(((incomeCents - expenseCents) / incomeCents) * 100)
      : null;

  let balancePoints: number;
  if (incomeCents > 0) {
    const ratio = (incomeCents - expenseCents) / incomeCents;
    if (ratio >= 0.3) {
      balancePoints = 65;
    } else if (ratio >= 0) {
      balancePoints = Math.round(35 + (ratio / 0.3) * 30);
    } else {
      balancePoints = Math.max(0, Math.round(35 + ratio * 35));
    }
  } else if (expenseCents > 0) {
    balancePoints = 15;
  } else {
    balancePoints = 50;
  }

  const limitsPoints =
    limitsTotalCount > 0
      ? Math.round((limitsWithinCount / limitsTotalCount) * 35)
      : incomeCents > 0 && expenseCents <= incomeCents
        ? 30
        : expenseCents === 0
          ? 35
          : 15;

  const value = Math.max(0, Math.min(100, balancePoints + limitsPoints));
  const level =
    value >= 80
      ? 'excellent'
      : value >= 60
        ? 'healthy'
        : value >= 40
          ? 'attention'
          : 'critical';

  return {
    value,
    level,
    savings_rate_pct: savingsRatePct,
    limits_within_count: limitsWithinCount,
    limits_total_count: limitsTotalCount,
  };
}

export async function getFinanceSummary(
  userId: string,
  monthParam?: string
): Promise<FinanceSummary> {
  const target = parseMonth(monthParam);
  const { startDate: monthStart, endExclusive: monthEndExclusive } = getMonthBounds(
    target.year,
    target.month
  );

  const seriesStartMonth = shiftMonth(target.year, target.month, -5);
  const seriesStartDate = `${seriesStartMonth.key}-01`;

  const [baseNetWorth, aggregates, rawCategories, limits, userTimeZone] =
    await Promise.all([
      getCumulativeNetWorthBefore(userId, seriesStartDate),
      getMonthlyAggregates(userId, seriesStartDate, monthEndExclusive),
      getCategoryExpenses(userId, monthStart, monthEndExclusive),
      findCategoryLimitsByUser(userId),
      getUserTimeZone(userId),
    ]);

  let runningNetWorth = baseNetWorth;
  const monthlySeries: MonthlyCashflowPoint[] = [];

  for (let offset = -5; offset <= 0; offset += 1) {
    const m = shiftMonth(target.year, target.month, offset);
    const agg = aggregates.get(m.key) ?? { income_cents: 0, expense_cents: 0 };
    const balance = agg.income_cents - agg.expense_cents;
    runningNetWorth += balance;

    monthlySeries.push({
      month: m.key,
      income_cents: agg.income_cents,
      expense_cents: agg.expense_cents,
      balance_cents: balance,
      net_worth_cents: runningNetWorth,
    });
  }

  const currentPoint = monthlySeries[monthlySeries.length - 1];
  const incomeCents = currentPoint.income_cents;
  const expenseCents = currentPoint.expense_cents;
  const balanceCents = currentPoint.balance_cents;
  const netWorthCents = currentPoint.net_worth_cents;

  const limitByCategory = new Map<string, FinanceCategoryLimit>();
  for (const limit of limits) {
    limitByCategory.set(limit.category, limit);
  }
  const expenseByCategory = new Map<string, number>();
  for (const item of rawCategories) {
    expenseByCategory.set(item.category, item.amount_cents);
  }

  const byCategory: CategoryBreakdownItem[] = rawCategories.map((item) => {
    const limit = limitByCategory.get(item.category);
    const limitCents = limit ? limit.monthly_limit_cents : null;
    const limitUsagePct =
      limitCents !== null && limitCents > 0
        ? Math.round((item.amount_cents / limitCents) * 100)
        : null;
    return {
      category: item.category,
      amount_cents: item.amount_cents,
      percentage:
        expenseCents > 0 ? Math.round((item.amount_cents / expenseCents) * 100) : 0,
      limit_cents: limitCents,
      limit_usage_pct: limitUsagePct,
    };
  });

  const alerts = buildAlerts(incomeCents, expenseCents, byCategory);
  const score = computeFinanceScore(incomeCents, expenseCents, limits, expenseByCategory);
  const forecast = computeFinanceForecast(
    target.year,
    target.month,
    incomeCents,
    expenseCents,
    userTimeZone
  );

  return {
    month: target.key,
    income_cents: incomeCents,
    expense_cents: expenseCents,
    balance_cents: balanceCents,
    net_worth_cents: netWorthCents,
    by_category: byCategory,
    monthly_series: monthlySeries,
    alerts,
    limits,
    score,
    forecast,
  };
}

export async function listTransactions(
  userId: string,
  options: { month?: string; type?: TransactionType } = {}
): Promise<Transaction[]> {
  if (options.month) {
    const target = parseMonth(options.month);
    const { startDate, endExclusive } = getMonthBounds(target.year, target.month);
    return findTransactionsByUser(userId, {
      startDate,
      endExclusive,
      type: options.type,
    });
  }

  return findTransactionsByUser(userId, { type: options.type });
}

export async function createTransaction(
  userId: string,
  input: CreateTransactionRequest
): Promise<{ transaction: Transaction; transactions: Transaction[] }> {
  if (!isValidCalendarDate(input.occurred_at)) {
    throw new FinanceError(400, 'Invalid "occurred_at" date. Expected YYYY-MM-DD.');
  }

  const normalized: CreateTransactionRequest = {
    type: input.type,
    category: input.category.trim(),
    description: input.description.trim(),
    amount_cents: input.amount_cents,
    occurred_at: input.occurred_at,
  };

  if (input.installments !== undefined && input.installments >= 2) {
    const created = await createInstallmentTransactionsForUser(
      userId,
      normalized,
      input.installments
    );
    return { transaction: created[0], transactions: created };
  }

  const created = await createTransactionForUser(userId, normalized);
  return { transaction: created, transactions: [created] };
}

export async function updateTransaction(
  transactionId: string,
  userId: string,
  input: UpdateTransactionRequest
): Promise<Transaction> {
  if (input.occurred_at !== undefined && !isValidCalendarDate(input.occurred_at)) {
    throw new FinanceError(400, 'Data inválida. Use o formato YYYY-MM-DD.');
  }

  const normalized: UpdateTransactionRequest = {};
  if (input.type !== undefined) {
    normalized.type = input.type;
  }
  if (input.category !== undefined) {
    normalized.category = input.category.trim();
  }
  if (input.description !== undefined) {
    normalized.description = input.description.trim();
  }
  if (input.amount_cents !== undefined) {
    normalized.amount_cents = input.amount_cents;
  }
  if (input.occurred_at !== undefined) {
    normalized.occurred_at = input.occurred_at;
  }

  const updated = await updateTransactionForUser(transactionId, userId, normalized);
  if (!updated) {
    throw new FinanceError(404, 'Transação não encontrada.');
  }

  return updated;
}

export async function deleteTransaction(
  transactionId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteTransactionForUser(transactionId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Transaction not found.');
  }
}

export async function listCategoryLimits(
  userId: string
): Promise<FinanceCategoryLimit[]> {
  return findCategoryLimitsByUser(userId);
}

export async function upsertCategoryLimit(
  userId: string,
  input: UpsertFinanceCategoryLimitRequest
): Promise<FinanceCategoryLimit> {
  return upsertCategoryLimitForUser(userId, {
    category: input.category.trim(),
    monthly_limit_cents: input.monthly_limit_cents,
  });
}

export async function deleteCategoryLimit(
  limitId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteCategoryLimitForUser(limitId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Limite de categoria não encontrado.');
  }
}

export async function listFinanceGoals(userId: string): Promise<FinanceGoal[]> {
  return findFinanceGoalsByUser(userId);
}

export async function createFinanceGoal(
  userId: string,
  input: CreateFinanceGoalRequest
): Promise<FinanceGoal> {
  if (input.target_date && !isValidCalendarDate(input.target_date)) {
    throw new FinanceError(400, 'Data alvo inválida. Use o formato YYYY-MM-DD.');
  }

  return createFinanceGoalForUser(userId, {
    kind: input.kind,
    title: input.title.trim(),
    target_cents: input.target_cents,
    saved_cents: input.saved_cents ?? 0,
    target_date: input.target_date ?? null,
  });
}

export async function updateFinanceGoal(
  goalId: string,
  userId: string,
  input: UpdateFinanceGoalRequest
): Promise<FinanceGoal> {
  const balanceMutators = [
    input.saved_cents !== undefined,
    input.add_cents !== undefined,
    input.withdraw_cents !== undefined,
  ].filter(Boolean).length;

  if (balanceMutators > 1) {
    throw new FinanceError(
      400,
      'Envie apenas um entre saved_cents, add_cents ou withdraw_cents na mesma atualização.'
    );
  }
  if (input.target_date && !isValidCalendarDate(input.target_date)) {
    throw new FinanceError(400, 'Data alvo inválida. Use o formato YYYY-MM-DD.');
  }

  const normalized: UpdateFinanceGoalRequest = {};
  if (input.kind !== undefined) normalized.kind = input.kind;
  if (input.title !== undefined) normalized.title = input.title.trim();
  if (input.target_cents !== undefined) normalized.target_cents = input.target_cents;
  if (input.saved_cents !== undefined) normalized.saved_cents = input.saved_cents;
  if (input.add_cents !== undefined) normalized.add_cents = input.add_cents;
  if (input.withdraw_cents !== undefined)
    normalized.withdraw_cents = input.withdraw_cents;
  if (input.entry_note !== undefined) {
    normalized.entry_note = input.entry_note ? input.entry_note.trim() || null : null;
  }
  if (input.target_date !== undefined) normalized.target_date = input.target_date;

  try {
    const updated = await updateFinanceGoalForUser(goalId, userId, normalized);
    if (!updated) {
      throw new FinanceError(404, 'Meta financeira não encontrada.');
    }
    return updated;
  } catch (error: unknown) {
    if (error instanceof InsufficientGoalBalanceError) {
      throw new FinanceError(400, error.message);
    }
    throw error;
  }
}

export async function listGoalEntries(
  goalId: string,
  userId: string
): Promise<FinanceGoalEntry[]> {
  const entries = await findGoalEntriesByGoalForUser(goalId, userId);
  if (!entries) {
    throw new FinanceError(404, 'Meta financeira não encontrada.');
  }
  return entries;
}

export async function deleteFinanceGoal(goalId: string, userId: string): Promise<void> {
  const deleted = await deleteFinanceGoalForUser(goalId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Meta financeira não encontrada.');
  }
}

export async function getFinanceAnnualSummary(
  userId: string,
  yearParam?: number
): Promise<FinanceAnnualSummary> {
  const userTimeZone = await getUserTimeZone(userId);
  const year = yearParam ?? getTodayPartsInTimeZone(userTimeZone).year;

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new FinanceError(400, 'Ano inválido. Informe um ano entre 2000 e 2100.');
  }

  const startDate = `${year}-01-01`;
  const endExclusive = `${year + 1}-01-01`;

  const [aggregates, rawCategories] = await Promise.all([
    getMonthlyAggregates(userId, startDate, endExclusive),
    getCategoryExpenses(userId, startDate, endExclusive),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;
  const months: FinanceAnnualMonthPoint[] = [];

  for (let m = 1; m <= 12; m += 1) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const agg = aggregates.get(key) ?? { income_cents: 0, expense_cents: 0 };
    totalIncome += agg.income_cents;
    totalExpense += agg.expense_cents;
    months.push({
      month: key,
      income_cents: agg.income_cents,
      expense_cents: agg.expense_cents,
      balance_cents: agg.income_cents - agg.expense_cents,
    });
  }

  const byCategory: CategoryBreakdownItem[] = rawCategories.map((item) => ({
    category: item.category,
    amount_cents: item.amount_cents,
    percentage:
      totalExpense > 0 ? Math.round((item.amount_cents / totalExpense) * 100) : 0,
  }));

  return {
    year,
    income_cents: totalIncome,
    expense_cents: totalExpense,
    balance_cents: totalIncome - totalExpense,
    months,
    by_category: byCategory,
  };
}

// Bills
export async function listFinanceBills(userId: string): Promise<FinanceBill[]> {
  return findFinanceBillsByUser(userId);
}

export async function createFinanceBill(
  userId: string,
  input: CreateFinanceBillRequest
): Promise<FinanceBill> {
  if (!isValidCalendarDate(input.due_date)) {
    throw new FinanceError(400, 'Data de vencimento inválida. Use YYYY-MM-DD.');
  }
  return createFinanceBillForUser(userId, {
    kind: input.kind ?? 'payable',
    title: input.title.trim(),
    category: input.category.trim(),
    amount_cents: input.amount_cents,
    due_date: input.due_date,
  });
}

export async function updateFinanceBill(
  billId: string,
  userId: string,
  input: UpdateFinanceBillRequest
): Promise<FinanceBill> {
  if (input.due_date !== undefined && !isValidCalendarDate(input.due_date)) {
    throw new FinanceError(400, 'Data de vencimento inválida. Use YYYY-MM-DD.');
  }

  const normalized: UpdateFinanceBillRequest = {};
  if (input.kind !== undefined) normalized.kind = input.kind;
  if (input.title !== undefined) normalized.title = input.title.trim();
  if (input.category !== undefined) normalized.category = input.category.trim();
  if (input.amount_cents !== undefined) normalized.amount_cents = input.amount_cents;
  if (input.due_date !== undefined) normalized.due_date = input.due_date;
  if (input.paid !== undefined) normalized.paid = input.paid;

  const updated = await updateFinanceBillForUser(billId, userId, normalized);
  if (!updated) {
    throw new FinanceError(404, 'Conta não encontrada.');
  }
  return updated;
}

function shiftYearMonth(
  year: number,
  month: number,
  offset: number
): { year: number; month: number } {
  const ord = year * 12 + (month - 1) + offset;
  return {
    year: Math.floor(ord / 12),
    month: (ord % 12) + 1,
  };
}

export async function getFinanceCashflowProjection(
  userId: string,
  monthsCount = 6
): Promise<FinanceCashflowProjection> {
  const count = Math.min(12, Math.max(1, Math.trunc(monthsCount)));
  const userTimeZone = await getUserTimeZone(userId);
  const today = getTodayPartsInTimeZone(userTimeZone);

  // Current cumulative balance up to the end of the current month
  const nextMonthAfterToday = shiftYearMonth(today.year, today.month, 1);
  const baseCutoff = `${nextMonthAfterToday.year}-${String(nextMonthAfterToday.month).padStart(2, '0')}-01`;

  const [baseBalance, rules, bills] = await Promise.all([
    getCumulativeNetWorthBefore(userId, baseCutoff),
    findRecurrenceRulesByUser(userId),
    findFinanceBillsByUser(userId),
  ]);

  const activeFinanceRules = rules.filter(
    (r) =>
      r.active &&
      (r.kind === 'finance_income' || r.kind === 'finance_expense') &&
      r.amount_cents !== null
  );
  const unpaidBills = bills.filter((b) => b.paid_at === null);

  let runningBalance = baseBalance;
  const months: CashflowProjectionMonth[] = [];

  for (let offset = 1; offset <= count; offset += 1) {
    const target = shiftYearMonth(today.year, today.month, offset);
    const monthKey = `${target.year}-${String(target.month).padStart(2, '0')}`;
    const lastDay = new Date(Date.UTC(target.year, target.month, 0)).getUTCDate();
    const rangeStart = `${monthKey}-01`;
    const rangeEnd = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

    let recurringIncome = 0;
    let recurringExpense = 0;
    for (const rule of activeFinanceRules) {
      const dates = computeOccurrenceDatesInRange(rule, rangeStart, rangeEnd);
      const totalRuleCents = (rule.amount_cents ?? 0) * dates.length;
      if (rule.kind === 'finance_income') {
        recurringIncome += totalRuleCents;
      } else {
        recurringExpense += totalRuleCents;
      }
    }

    let billsReceivable = 0;
    let billsPayable = 0;
    for (const bill of unpaidBills) {
      if (bill.due_date.slice(0, 7) !== monthKey) continue;
      if (bill.kind === 'receivable') {
        billsReceivable += bill.amount_cents;
      } else {
        billsPayable += bill.amount_cents;
      }
    }

    const projectedIncome = recurringIncome + billsReceivable;
    const projectedExpense = recurringExpense + billsPayable;
    const projectedNet = projectedIncome - projectedExpense;
    runningBalance += projectedNet;

    months.push({
      month: monthKey,
      projected_income_cents: projectedIncome,
      projected_expense_cents: projectedExpense,
      projected_net_cents: projectedNet,
      projected_cumulative_cents: runningBalance,
      scheduled_bills_payable_cents: billsPayable,
      scheduled_bills_receivable_cents: billsReceivable,
      recurring_income_cents: recurringIncome,
      recurring_expense_cents: recurringExpense,
    });
  }

  return {
    base_balance_cents: baseBalance,
    months,
  };
}

export async function deleteFinanceBill(billId: string, userId: string): Promise<void> {
  const deleted = await deleteFinanceBillForUser(billId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Conta não encontrada.');
  }
}

// Investments
export async function listFinanceInvestments(
  userId: string
): Promise<FinanceInvestment[]> {
  return findFinanceInvestmentsByUser(userId);
}

export async function createFinanceInvestment(
  userId: string,
  input: CreateFinanceInvestmentRequest
): Promise<FinanceInvestment> {
  return createFinanceInvestmentForUser(userId, {
    name: input.name.trim(),
    category: input.category.trim(),
    invested_cents: input.invested_cents,
    current_cents: input.current_cents,
  });
}

export async function updateFinanceInvestment(
  investmentId: string,
  userId: string,
  input: UpdateFinanceInvestmentRequest
): Promise<FinanceInvestment> {
  const normalized: UpdateFinanceInvestmentRequest = {};
  if (input.name !== undefined) normalized.name = input.name.trim();
  if (input.category !== undefined) normalized.category = input.category.trim();
  if (input.invested_cents !== undefined)
    normalized.invested_cents = input.invested_cents;
  if (input.current_cents !== undefined) normalized.current_cents = input.current_cents;

  const updated = await updateFinanceInvestmentForUser(investmentId, userId, normalized);
  if (!updated) {
    throw new FinanceError(404, 'Investimento não encontrado.');
  }
  return updated;
}

export async function deleteFinanceInvestment(
  investmentId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteFinanceInvestmentForUser(investmentId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Investimento não encontrado.');
  }
}
