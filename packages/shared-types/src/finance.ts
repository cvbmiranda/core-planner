export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  category: string;
  description: string;
  /** Positive integer amount in cents */
  amount_cents: number;
  /** Calendar date in YYYY-MM-DD format */
  occurred_at: string;
  created_at: string;
  updated_at: string;
}

export interface CreateTransactionRequest {
  type: TransactionType;
  category: string;
  description: string;
  amount_cents: number;
  occurred_at: string;
}

export interface UpdateTransactionRequest {
  type?: TransactionType;
  category?: string;
  description?: string;
  amount_cents?: number;
  occurred_at?: string;
}

export interface CategoryBreakdownItem {
  category: string;
  amount_cents: number;
  percentage: number;
}

export interface MonthlyCashflowPoint {
  month: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  net_worth_cents: number;
}

export type FinanceAlertSeverity = 'info' | 'warning' | 'danger';

export interface FinanceAlert {
  code: 'EXPENSE_EXCEEDS_INCOME' | 'CATEGORY_CONCENTRATION' | 'LOW_SAVINGS_RATE';
  severity: FinanceAlertSeverity;
  message: string;
  category?: string;
}

export interface FinanceSummary {
  month: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  net_worth_cents: number;
  by_category: CategoryBreakdownItem[];
  monthly_series: MonthlyCashflowPoint[];
  alerts: FinanceAlert[];
}
