import type {
  CategoryBreakdownItem,
  CreateFinanceGoalRequest,
  CreateTransactionRequest,
  FinanceAlert,
  FinanceCategoryLimit,
  FinanceForecast,
  FinanceGoal,
  FinanceScore,
  FinanceSummary,
  MonthlyCashflowPoint,
  Transaction,
  TransactionType,
  UpdateFinanceGoalRequest,
  UpdateTransactionRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createFinanceGoalForUser,
  deleteCategoryLimitForUser,
  deleteFinanceGoalForUser,
  findCategoryLimitsByUser,
  findFinanceGoalsByUser,
  getUserTimeZone,
  updateFinanceGoalForUser,
  upsertCategoryLimitForUser,
} from './finance-planning.repository.js';
import {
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

function getTodayPartsInTimeZone(timeZone: string): {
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
    }).formatToParts(new Date());
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  } catch {
    // Fallback to UTC/server clock
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function computeFinanceForecast(
  targetYear: number,
  targetMonth: number,
  incomeCents: number,
  expenseCents: number,
  timeZone: string
): FinanceForecast {
  const daysInMonth = Math.max(1, new Date(targetYear, targetMonth, 0).getDate());
  const today = getTodayPartsInTimeZone(timeZone);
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

  return {
    days_elapsed: daysElapsed,
    days_in_month: daysInMonth,
    daily_expense_avg_cents: dailyExpenseAvgCents,
    projected_expense_cents: projectedExpenseCents,
    projected_balance_cents: projectedBalanceCents,
    is_current_month: isCurrentMonth,
  };
}

function computeFinanceScore(
  incomeCents: number,
  expenseCents: number,
  limits: FinanceCategoryLimit[],
  expenseByCategory: Map<string, number>
): FinanceScore {
  const limitsTotalCount = limits.length;
  const limitsWithinCount = limits.filter(
    (limit) => (expenseByCategory.get(limit.category) ?? 0) <= limit.monthly_limit_cents
  ).length;

  if (incomeCents === 0 && expenseCents === 0 && limitsTotalCount === 0) {
    return {
      value: null,
      level: 'no_data',
      savings_rate_pct: null,
      limits_within_count: 0,
      limits_total_count: 0,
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
): Promise<Transaction> {
  if (!isValidCalendarDate(input.occurred_at)) {
    throw new FinanceError(400, 'Invalid "occurred_at" date. Expected YYYY-MM-DD.');
  }

  return createTransactionForUser(userId, {
    type: input.type,
    category: input.category.trim(),
    description: input.description.trim(),
    amount_cents: input.amount_cents,
    occurred_at: input.occurred_at,
  });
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
  if (input.saved_cents !== undefined && input.add_cents !== undefined) {
    throw new FinanceError(
      400,
      'Envie apenas saved_cents ou add_cents na mesma atualização.'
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
  if (input.target_date !== undefined) normalized.target_date = input.target_date;

  const updated = await updateFinanceGoalForUser(goalId, userId, normalized);
  if (!updated) {
    throw new FinanceError(404, 'Meta financeira não encontrada.');
  }

  return updated;
}

export async function deleteFinanceGoal(goalId: string, userId: string): Promise<void> {
  const deleted = await deleteFinanceGoalForUser(goalId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Meta financeira não encontrada.');
  }
}
