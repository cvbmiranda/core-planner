import type { CategoryBreakdownItem, Transaction, TransactionType } from './finance.js';

export type CategorizationRuleDirection = 'any' | 'income' | 'expense';

export interface FinanceCategorizationRule {
  id: string;
  user_id: string;
  pattern: string;
  direction: CategorizationRuleDirection;
  category: string;
  priority: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateCategorizationRuleRequest {
  pattern: string;
  direction?: CategorizationRuleDirection;
  category: string;
  priority?: number;
}

export interface UpdateCategorizationRuleRequest {
  pattern?: string;
  direction?: CategorizationRuleDirection;
  category?: string;
  priority?: number;
  active?: boolean;
}

export type StatementImportFormat = 'csv' | 'ofx';

export interface ImportPreviewRequest {
  format: StatementImportFormat;
  content: string;
}

export interface ImportPreviewItem {
  rowIndex: number;
  occurred_at: string;
  type: TransactionType;
  description: string;
  amount_cents: number;
  category: string;
  matched_rule_id: string | null;
  dedup_hash: string;
  is_duplicate: boolean;
}

export interface ImportInvalidRow {
  rowIndex: number;
  raw: string;
  reason: string;
}

export interface ImportPreviewResponse {
  format: StatementImportFormat;
  totalRows: number;
  readyCount: number;
  duplicateCount: number;
  invalidCount: number;
  items: ImportPreviewItem[];
  invalidRows: ImportInvalidRow[];
}

export interface ImportCommitItem {
  occurred_at: string;
  type: TransactionType;
  description: string;
  amount_cents: number;
  category: string;
  dedup_hash: string;
}

export interface ImportCommitRequest {
  items: ImportCommitItem[];
}

export interface ImportCommitResponse {
  batchId: string;
  importedCount: number;
  skippedDuplicates: number;
}

export interface FinancePeriodReport {
  from: string;
  to: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  transaction_count: number;
  by_category: CategoryBreakdownItem[];
  transactions: Transaction[];
}
