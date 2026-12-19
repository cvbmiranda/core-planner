import type {
  CategoryBreakdownItem,
  CreateTransactionRequest,
  FinanceAlert,
  FinanceSummary,
  MonthlyCashflowPoint,
  Transaction,
  TransactionType,
  UpdateTransactionRequest,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';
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
    if (item.percentage >= CATEGORY_CONCENTRATION_THRESHOLD) {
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

  const [baseNetWorth, aggregates, rawCategories] = await Promise.all([
    getCumulativeNetWorthBefore(userId, seriesStartDate),
    getMonthlyAggregates(userId, seriesStartDate, monthEndExclusive),
    getCategoryExpenses(userId, monthStart, monthEndExclusive),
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

  const byCategory: CategoryBreakdownItem[] = rawCategories.map((item) => ({
    category: item.category,
    amount_cents: item.amount_cents,
    percentage:
      expenseCents > 0 ? Math.round((item.amount_cents / expenseCents) * 100) : 0,
  }));

  const alerts = buildAlerts(incomeCents, expenseCents, byCategory);

  return {
    month: target.key,
    income_cents: incomeCents,
    expense_cents: expenseCents,
    balance_cents: balanceCents,
    net_worth_cents: netWorthCents,
    by_category: byCategory,
    monthly_series: monthlySeries,
    alerts,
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
