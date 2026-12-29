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

export interface FinanceCategoryLimit {
  id: string;
  user_id: string;
  category: string;
  monthly_limit_cents: number;
  created_at: string;
  updated_at: string;
}

export interface UpsertFinanceCategoryLimitRequest {
  category: string;
  monthly_limit_cents: number;
}

export type FinanceGoalKind = 'goal' | 'wishlist';

export interface FinanceGoal {
  id: string;
  user_id: string;
  kind: FinanceGoalKind;
  title: string;
  target_cents: number;
  saved_cents: number;
  target_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateFinanceGoalRequest {
  kind: FinanceGoalKind;
  title: string;
  target_cents: number;
  saved_cents?: number;
  target_date?: string | null;
}

export interface UpdateFinanceGoalRequest {
  kind?: FinanceGoalKind;
  title?: string;
  target_cents?: number;
  saved_cents?: number;
  /** Positive integer increment added atomically to saved_cents */
  add_cents?: number;
  target_date?: string | null;
}

export interface CategoryBreakdownItem {
  category: string;
  amount_cents: number;
  percentage: number;
  limit_cents?: number | null;
  limit_usage_pct?: number | null;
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
  code:
    | 'EXPENSE_EXCEEDS_INCOME'
    | 'CATEGORY_CONCENTRATION'
    | 'LOW_SAVINGS_RATE'
    | 'CATEGORY_LIMIT_EXCEEDED';
  severity: FinanceAlertSeverity;
  message: string;
  category?: string;
}

export type FinanceScoreLevel =
  'no_data' | 'critical' | 'attention' | 'healthy' | 'excellent';

export interface FinanceScore {
  value: number | null;
  level: FinanceScoreLevel;
  savings_rate_pct: number | null;
  limits_within_count: number;
  limits_total_count: number;
}

export interface FinanceForecast {
  days_elapsed: number;
  days_in_month: number;
  daily_expense_avg_cents: number;
  projected_expense_cents: number;
  projected_balance_cents: number;
  is_current_month: boolean;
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
  limits: FinanceCategoryLimit[];
  score: FinanceScore;
  forecast: FinanceForecast;
}
