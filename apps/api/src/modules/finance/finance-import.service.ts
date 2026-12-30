import type {
  CategoryBreakdownItem,
  CreateCategorizationRuleRequest,
  FinanceCategorizationRule,
  FinancePeriodReport,
  ImportCommitItem,
  ImportCommitResponse,
  ImportPreviewItem,
  ImportPreviewRequest,
  ImportPreviewResponse,
  UpdateCategorizationRuleRequest,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  formatReportCsv,
  matchCategorizationRule,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ROWS,
  parseCsvStatement,
  parseOfxStatement,
} from './finance-import.parser.js';
import {
  commitImportedTransactionsForUser,
  createCategorizationRuleForUser,
  deleteCategorizationRuleForUser,
  findCategorizationRulesByUser,
  findExistingImportHashesForUser,
  updateCategorizationRuleForUser,
} from './finance-import.repository.js';
import { findTransactionsByUser } from './finance.repository.js';
import { FinanceError } from './finance.service.js';

function addOneDay(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export async function listCategorizationRules(
  userId: string
): Promise<FinanceCategorizationRule[]> {
  return findCategorizationRulesByUser(userId);
}

export async function createCategorizationRule(
  userId: string,
  input: CreateCategorizationRuleRequest
): Promise<FinanceCategorizationRule> {
  return createCategorizationRuleForUser(userId, input);
}

export async function updateCategorizationRule(
  ruleId: string,
  userId: string,
  input: UpdateCategorizationRuleRequest
): Promise<FinanceCategorizationRule> {
  const updated = await updateCategorizationRuleForUser(ruleId, userId, input);
  if (!updated) {
    throw new FinanceError(404, 'Regra de categorização não encontrada.');
  }
  return updated;
}

export async function deleteCategorizationRule(
  ruleId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteCategorizationRuleForUser(ruleId, userId);
  if (!deleted) {
    throw new FinanceError(404, 'Regra de categorização não encontrada.');
  }
}

export async function previewStatementImport(
  userId: string,
  input: ImportPreviewRequest
): Promise<ImportPreviewResponse> {
  if (Buffer.byteLength(input.content, 'utf8') > MAX_IMPORT_BYTES) {
    throw new FinanceError(413, 'Arquivo excede o limite máximo de 500 KB.');
  }

  const parsed =
    input.format === 'ofx'
      ? parseOfxStatement(input.content)
      : parseCsvStatement(input.content);

  const [rules, existingHashes] = await Promise.all([
    findCategorizationRulesByUser(userId),
    findExistingImportHashesForUser(
      userId,
      parsed.rows.map((r) => r.dedup_hash)
    ),
  ]);

  const items: ImportPreviewItem[] = parsed.rows.map((row) => {
    const matched = matchCategorizationRule(rules, row.description, row.type);
    return {
      rowIndex: row.rowIndex,
      occurred_at: row.occurred_at,
      type: row.type,
      description: row.description,
      amount_cents: row.amount_cents,
      category: matched.category,
      matched_rule_id: matched.matchedRuleId,
      dedup_hash: row.dedup_hash,
      is_duplicate: existingHashes.has(row.dedup_hash),
    };
  });

  const duplicateCount = items.filter((i) => i.is_duplicate).length;
  const readyCount = items.length - duplicateCount;

  return {
    format: input.format,
    totalRows: items.length + parsed.invalidRows.length,
    readyCount,
    duplicateCount,
    invalidCount: parsed.invalidRows.length,
    items,
    invalidRows: parsed.invalidRows,
  };
}

export async function commitStatementImport(
  userId: string,
  items: ImportCommitItem[]
): Promise<ImportCommitResponse> {
  if (items.length === 0) {
    throw new FinanceError(400, 'Selecione ao menos um lançamento para importar.');
  }
  if (items.length > MAX_IMPORT_ROWS) {
    throw new FinanceError(
      400,
      `Limite máximo de ${MAX_IMPORT_ROWS} lançamentos por importação.`
    );
  }

  for (const item of items) {
    if (!isValidCalendarDate(item.occurred_at)) {
      throw new FinanceError(400, `Data inválida na importação: ${item.occurred_at}.`);
    }
  }

  return commitImportedTransactionsForUser(userId, items);
}

export async function getFinancePeriodReport(
  userId: string,
  from: string,
  to: string
): Promise<FinancePeriodReport> {
  if (!isValidCalendarDate(from) || !isValidCalendarDate(to)) {
    throw new FinanceError(400, 'Datas inválidas. Use o formato AAAA-MM-DD.');
  }
  if (from > to) {
    throw new FinanceError(
      400,
      'A data inicial deve ser anterior ou igual à data final.'
    );
  }

  const endExclusive = addOneDay(to);
  const transactions = await findTransactionsByUser(userId, {
    startDate: from,
    endExclusive,
  });

  let incomeCents = 0;
  let expenseCents = 0;
  const expenseByCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === 'income') {
      incomeCents += tx.amount_cents;
    } else {
      expenseCents += tx.amount_cents;
      expenseByCategory.set(
        tx.category,
        (expenseByCategory.get(tx.category) ?? 0) + tx.amount_cents
      );
    }
  }

  const byCategory: CategoryBreakdownItem[] = Array.from(expenseByCategory.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount_cents]) => ({
      category,
      amount_cents,
      percentage:
        expenseCents > 0 ? Math.round((amount_cents / expenseCents) * 1000) / 10 : 0,
    }));

  return {
    from,
    to,
    income_cents: incomeCents,
    expense_cents: expenseCents,
    balance_cents: incomeCents - expenseCents,
    transaction_count: transactions.length,
    by_category: byCategory,
    transactions,
  };
}

export { formatReportCsv };
