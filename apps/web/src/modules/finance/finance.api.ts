import type {
  CreateFinanceBillRequest,
  CreateFinanceGoalRequest,
  CreateFinanceInvestmentRequest,
  CreateTransactionRequest,
  FinanceAnnualSummary,
  FinanceBill,
  FinanceCashflowProjection,
  FinanceCategoryLimit,
  FinanceGoal,
  FinanceGoalEntry,
  FinanceInvestment,
  FinanceSummary,
  Transaction,
  TransactionType,
  UpdateFinanceBillRequest,
  UpdateFinanceGoalRequest,
  UpdateFinanceInvestmentRequest,
  UpdateTransactionRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export function formatCentsBRL(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  const formattedReais = new Intl.NumberFormat('pt-BR').format(reais);
  return `${sign}R$ ${formattedReais},${centavos}`;
}

export function formatCentsForInput(cents: number): string {
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  return `${reais},${centavos}`;
}

/**
 * Parses BRL/US formatted decimal strings (e.g. "1.234,56", "1234.56", "42,5", "100")
 * into exact positive integer cents using string parsing (no float multiplication).
 */
export function parseCurrencyToCents(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/^R\$\s*/i, '')
    .replace(/\s+/g, '');
  if (!cleaned || !/^[0-9.,]+$/.test(cleaned)) {
    return null;
  }

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let intPart = cleaned;
  let fracPart = '';

  if (lastComma !== -1 && lastDot !== -1) {
    const decimalSep = lastComma > lastDot ? ',' : '.';
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    const splitIndex = Math.max(lastComma, lastDot);
    const rawInt = cleaned.slice(0, splitIndex);
    fracPart = cleaned.slice(splitIndex + 1);

    if (rawInt.includes(decimalSep) || !/^\d{1,2}$/.test(fracPart)) {
      return null;
    }
    const thousandsRegex = new RegExp(`^\\d{1,3}(\\${thousandsSep}\\d{3})*$`);
    if (!thousandsRegex.test(rawInt)) {
      return null;
    }
    intPart = rawInt.split(thousandsSep).join('');
  } else if (lastComma !== -1) {
    const parts = cleaned.split(',');
    if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) {
      return null;
    }
    intPart = parts[0];
    fracPart = parts[1];
  } else if (lastDot !== -1) {
    const parts = cleaned.split('.');
    if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1])) {
      intPart = parts[0];
      fracPart = parts[1];
    } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      intPart = parts.join('');
    } else {
      return null;
    }
  }

  if (!/^\d+$/.test(intPart)) {
    return null;
  }

  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    return null;
  }

  return cents;
}

export async function fetchFinanceSummary(
  token: string,
  month: string
): Promise<FinanceSummary> {
  const params = new URLSearchParams({ month });
  const data = await apiRequest<{ summary: FinanceSummary }>(
    `/finance/summary?${params.toString()}`,
    { token }
  );
  return data.summary;
}

export async function fetchTransactions(
  token: string,
  month: string,
  type?: TransactionType
): Promise<Transaction[]> {
  const params = new URLSearchParams({ month });
  if (type) {
    params.set('type', type);
  }
  const data = await apiRequest<{ transactions: Transaction[] }>(
    `/finance/transactions?${params.toString()}`,
    { token }
  );
  return data.transactions;
}

export async function createTransactionApi(
  token: string,
  input: CreateTransactionRequest
): Promise<Transaction> {
  const data = await apiRequest<{ transaction: Transaction }>('/finance/transactions', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.transaction;
}

export async function updateTransactionApi(
  token: string,
  transactionId: string,
  input: UpdateTransactionRequest
): Promise<Transaction> {
  const data = await apiRequest<{ transaction: Transaction }>(
    `/finance/transactions/${transactionId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.transaction;
}

export async function deleteTransactionApi(
  token: string,
  transactionId: string
): Promise<void> {
  await apiRequest<void>(`/finance/transactions/${transactionId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchCategoryLimits(
  token: string
): Promise<FinanceCategoryLimit[]> {
  const data = await apiRequest<{ limits: FinanceCategoryLimit[] }>('/finance/limits', {
    token,
  });
  return data.limits;
}

export async function upsertCategoryLimitApi(
  token: string,
  input: UpsertFinanceCategoryLimitRequest
): Promise<FinanceCategoryLimit> {
  const data = await apiRequest<{ limit: FinanceCategoryLimit }>('/finance/limits', {
    method: 'PUT',
    token,
    body: JSON.stringify(input),
  });
  return data.limit;
}

export async function deleteCategoryLimitApi(
  token: string,
  limitId: string
): Promise<void> {
  await apiRequest<void>(`/finance/limits/${limitId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchFinanceGoals(token: string): Promise<FinanceGoal[]> {
  const data = await apiRequest<{ goals: FinanceGoal[] }>('/finance/goals', {
    token,
  });
  return data.goals;
}

export async function createFinanceGoalApi(
  token: string,
  input: CreateFinanceGoalRequest
): Promise<FinanceGoal> {
  const data = await apiRequest<{ goal: FinanceGoal }>('/finance/goals', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function updateFinanceGoalApi(
  token: string,
  goalId: string,
  input: UpdateFinanceGoalRequest
): Promise<FinanceGoal> {
  const data = await apiRequest<{ goal: FinanceGoal }>(`/finance/goals/${goalId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function deleteFinanceGoalApi(token: string, goalId: string): Promise<void> {
  await apiRequest<void>(`/finance/goals/${goalId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchGoalEntries(
  token: string,
  goalId: string
): Promise<FinanceGoalEntry[]> {
  const data = await apiRequest<{ entries: FinanceGoalEntry[] }>(
    `/finance/goals/${goalId}/entries`,
    { token }
  );
  return data.entries;
}

export async function fetchFinanceAnnual(
  token: string,
  year: number
): Promise<FinanceAnnualSummary> {
  const params = new URLSearchParams({ year: String(year) });
  const data = await apiRequest<{ annual: FinanceAnnualSummary }>(
    `/finance/annual?${params.toString()}`,
    { token }
  );
  return data.annual;
}

export async function fetchFinanceCashflowProjection(
  token: string,
  months = 6
): Promise<FinanceCashflowProjection> {
  const params = new URLSearchParams({ months: String(months) });
  const data = await apiRequest<{ projection: FinanceCashflowProjection }>(
    `/finance/cashflow-projection?${params.toString()}`,
    { token }
  );
  return data.projection;
}

export async function fetchFinanceBills(
  token: string,
  month?: string
): Promise<FinanceBill[]> {
  const query = month ? `?${new URLSearchParams({ month }).toString()}` : '';
  const data = await apiRequest<{ bills: FinanceBill[] }>(`/finance/bills${query}`, {
    token,
  });
  return data.bills;
}

export async function createFinanceBillApi(
  token: string,
  input: CreateFinanceBillRequest
): Promise<FinanceBill> {
  const data = await apiRequest<{ bill: FinanceBill }>('/finance/bills', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.bill;
}

export async function updateFinanceBillApi(
  token: string,
  billId: string,
  input: UpdateFinanceBillRequest
): Promise<FinanceBill> {
  const data = await apiRequest<{ bill: FinanceBill }>(`/finance/bills/${billId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.bill;
}

export async function deleteFinanceBillApi(token: string, billId: string): Promise<void> {
  await apiRequest<void>(`/finance/bills/${billId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchFinanceInvestments(
  token: string
): Promise<FinanceInvestment[]> {
  const data = await apiRequest<{ investments: FinanceInvestment[] }>(
    '/finance/investments',
    { token }
  );
  return data.investments;
}

export async function createFinanceInvestmentApi(
  token: string,
  input: CreateFinanceInvestmentRequest
): Promise<FinanceInvestment> {
  const data = await apiRequest<{ investment: FinanceInvestment }>(
    '/finance/investments',
    {
      method: 'POST',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.investment;
}

export async function updateFinanceInvestmentApi(
  token: string,
  investmentId: string,
  input: UpdateFinanceInvestmentRequest
): Promise<FinanceInvestment> {
  const data = await apiRequest<{ investment: FinanceInvestment }>(
    `/finance/investments/${investmentId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.investment;
}

export async function deleteFinanceInvestmentApi(
  token: string,
  investmentId: string
): Promise<void> {
  await apiRequest<void>(`/finance/investments/${investmentId}`, {
    method: 'DELETE',
    token,
  });
}
