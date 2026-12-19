import type {
  CreateTransactionRequest,
  FinanceSummary,
  Transaction,
  TransactionType,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

async function request<T>(
  path: string,
  options: RequestInit & { token: string }
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  reqHeaders.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | { message?: string }
    | null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.message ?? `Erro na requisição (${response.status})`
    );
  }

  return payload as T;
}

export function formatCentsBRL(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const reais = Math.floor(abs / 100);
  const centavos = String(abs % 100).padStart(2, '0');
  const formattedReais = new Intl.NumberFormat('pt-BR').format(reais);
  return `${sign}R$ ${formattedReais},${centavos}`;
}

/**
 * Parses BRL/US formatted decimal strings (e.g. "1.234,56", "1234.56", "42,5", "100")
 * into exact positive integer cents using string parsing (no float multiplication).
 */
export function parseCurrencyToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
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
  const data = await request<{ summary: FinanceSummary }>(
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
  const data = await request<{ transactions: Transaction[] }>(
    `/finance/transactions?${params.toString()}`,
    { token }
  );
  return data.transactions;
}

export async function createTransactionApi(
  token: string,
  input: CreateTransactionRequest
): Promise<Transaction> {
  const data = await request<{ transaction: Transaction }>('/finance/transactions', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.transaction;
}

export async function deleteTransactionApi(
  token: string,
  transactionId: string
): Promise<void> {
  await request<void>(`/finance/transactions/${transactionId}`, {
    method: 'DELETE',
    token,
  });
}
