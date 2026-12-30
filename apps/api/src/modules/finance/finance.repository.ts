import { randomUUID } from 'node:crypto';
import type {
  CreateTransactionRequest,
  Transaction,
  TransactionType,
  UpdateTransactionRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface TransactionRow {
  id: string;
  user_id: string;
  type: TransactionType;
  category: string;
  description: string;
  amount_cents: string | number;
  occurred_at: string;
  installment_group_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  created_at: Date;
  updated_at: Date;
}

interface MonthlyAggregateRow {
  month: string;
  income_cents: string | number;
  expense_cents: string | number;
}

interface CategoryExpenseRow {
  category: string;
  amount_cents: string | number;
}

export function toSafeCents(value: string | number | null | undefined): number {
  const num = Number(value ?? 0);
  if (!Number.isSafeInteger(num)) {
    throw new Error('Monetary value exceeds safe integer bounds.');
  }
  return num;
}

function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    user_id: row.user_id,
    type: row.type,
    category: row.category,
    description: row.description,
    amount_cents: toSafeCents(row.amount_cents),
    occurred_at: row.occurred_at,
    installment_group_id: row.installment_group_id,
    installment_number:
      row.installment_number === null ? null : Number(row.installment_number),
    installment_total:
      row.installment_total === null ? null : Number(row.installment_total),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export function addMonthsClamped(dateKey: string, deltaMonths: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = new Date(targetYear, targetMonth, 0).getDate();
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Splits a positive integer amount in cents across `installments` parts.
 * Any remainder cents are added to the first installment so the sum matches exactly.
 */
export function splitInstallmentCents(
  amountCents: number,
  installments: number
): number[] {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error('amountCents must be a positive safe integer.');
  }
  if (!Number.isInteger(installments) || installments < 1) {
    throw new Error('installments must be an integer >= 1.');
  }
  const baseCents = Math.floor(amountCents / installments);
  const remainderCents = amountCents - baseCents * installments;
  return Array.from({ length: installments }, (_, idx) =>
    idx === 0 ? baseCents + remainderCents : baseCents
  );
}

export interface FindTransactionsFilter {
  startDate?: string;
  endExclusive?: string;
  type?: TransactionType;
}

export async function findTransactionsByUser(
  userId: string,
  filter: FindTransactionsFilter = {}
): Promise<Transaction[]> {
  const conditions = ['user_id = $1'];
  const values: unknown[] = [userId];

  if (filter.startDate) {
    values.push(filter.startDate);
    conditions.push(`occurred_at >= $${values.length}::date`);
  }
  if (filter.endExclusive) {
    values.push(filter.endExclusive);
    conditions.push(`occurred_at < $${values.length}::date`);
  }
  if (filter.type) {
    values.push(filter.type);
    conditions.push(`type = $${values.length}`);
  }

  const result = await pool.query<TransactionRow>(
    `SELECT id, user_id, type, category, description, amount_cents,
            TO_CHAR(occurred_at, 'YYYY-MM-DD') AS occurred_at,
            installment_group_id, installment_number, installment_total,
            created_at, updated_at
     FROM transactions
     WHERE ${conditions.join(' AND ')}
     ORDER BY occurred_at DESC, created_at DESC`,
    values
  );

  return result.rows.map(toTransaction);
}

export async function createTransactionForUser(
  userId: string,
  input: CreateTransactionRequest
): Promise<Transaction> {
  const result = await pool.query<TransactionRow>(
    `INSERT INTO transactions (user_id, type, category, description, amount_cents, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6::date)
     RETURNING id, user_id, type, category, description, amount_cents,
               TO_CHAR(occurred_at, 'YYYY-MM-DD') AS occurred_at,
               installment_group_id, installment_number, installment_total,
               created_at, updated_at`,
    [
      userId,
      input.type,
      input.category,
      input.description,
      input.amount_cents,
      input.occurred_at,
    ]
  );

  return toTransaction(result.rows[0]);
}

export async function createInstallmentTransactionsForUser(
  userId: string,
  input: CreateTransactionRequest,
  installments: number
): Promise<Transaction[]> {
  const groupId = randomUUID();
  const parts = splitInstallmentCents(input.amount_cents, installments);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created: Transaction[] = [];

    for (let i = 1; i <= installments; i += 1) {
      const partCents = parts[i - 1];
      const occurredAt = addMonthsClamped(input.occurred_at, i - 1);
      const description = `${input.description} (${i}/${installments})`.slice(0, 160);

      const res = await client.query<TransactionRow>(
        `INSERT INTO transactions (
           user_id, type, category, description, amount_cents, occurred_at,
           installment_group_id, installment_number, installment_total
         )
         VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8, $9)
         RETURNING id, user_id, type, category, description, amount_cents,
                   TO_CHAR(occurred_at, 'YYYY-MM-DD') AS occurred_at,
                   installment_group_id, installment_number, installment_total,
                   created_at, updated_at`,
        [
          userId,
          input.type,
          input.category,
          description,
          partCents,
          occurredAt,
          groupId,
          i,
          installments,
        ]
      );
      created.push(toTransaction(res.rows[0]));
    }

    await client.query('COMMIT');
    return created;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updateTransactionForUser(
  transactionId: string,
  userId: string,
  input: UpdateTransactionRequest
): Promise<Transaction | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.type !== undefined) {
    values.push(input.type);
    sets.push(`type = $${values.length}`);
  }
  if (input.category !== undefined) {
    values.push(input.category);
    sets.push(`category = $${values.length}`);
  }
  if (input.description !== undefined) {
    values.push(input.description);
    sets.push(`description = $${values.length}`);
  }
  if (input.amount_cents !== undefined) {
    values.push(input.amount_cents);
    sets.push(`amount_cents = $${values.length}`);
  }
  if (input.occurred_at !== undefined) {
    values.push(input.occurred_at);
    sets.push(`occurred_at = $${values.length}::date`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<TransactionRow>(
      `SELECT id, user_id, type, category, description, amount_cents,
              TO_CHAR(occurred_at, 'YYYY-MM-DD') AS occurred_at,
              installment_group_id, installment_number, installment_total,
              created_at, updated_at
       FROM transactions
       WHERE id = $1 AND user_id = $2`,
      [transactionId, userId]
    );
    return existing.rows[0] ? toTransaction(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(transactionId, userId);

  const result = await pool.query<TransactionRow>(
    `UPDATE transactions
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, type, category, description, amount_cents,
               TO_CHAR(occurred_at, 'YYYY-MM-DD') AS occurred_at,
               installment_group_id, installment_number, installment_total,
               created_at, updated_at`,
    values
  );

  return result.rows[0] ? toTransaction(result.rows[0]) : null;
}

export async function deleteTransactionForUser(
  transactionId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM transactions
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [transactionId, userId]
  );

  return result.rowCount === 1;
}

export async function getCumulativeNetWorthBefore(
  userId: string,
  endExclusive: string
): Promise<number> {
  const result = await pool.query<{ net_cents: string | null }>(
    `SELECT COALESCE(
       SUM(CASE WHEN type = 'income' THEN amount_cents ELSE -amount_cents END),
       0
     )::bigint AS net_cents
     FROM transactions
     WHERE user_id = $1 AND occurred_at < $2::date`,
    [userId, endExclusive]
  );

  return toSafeCents(result.rows[0]?.net_cents ?? 0);
}

export async function getMonthlyAggregates(
  userId: string,
  startDate: string,
  endExclusive: string
): Promise<Map<string, { income_cents: number; expense_cents: number }>> {
  const result = await pool.query<MonthlyAggregateRow>(
    `SELECT TO_CHAR(occurred_at, 'YYYY-MM') AS month,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0)::bigint AS income_cents,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0)::bigint AS expense_cents
     FROM transactions
     WHERE user_id = $1
       AND occurred_at >= $2::date
       AND occurred_at < $3::date
     GROUP BY TO_CHAR(occurred_at, 'YYYY-MM')
     ORDER BY month ASC`,
    [userId, startDate, endExclusive]
  );

  const map = new Map<string, { income_cents: number; expense_cents: number }>();
  for (const row of result.rows) {
    map.set(row.month, {
      income_cents: toSafeCents(row.income_cents),
      expense_cents: toSafeCents(row.expense_cents),
    });
  }
  return map;
}

export async function getCategoryExpenses(
  userId: string,
  startDate: string,
  endExclusive: string
): Promise<{ category: string; amount_cents: number }[]> {
  const result = await pool.query<CategoryExpenseRow>(
    `SELECT category,
            COALESCE(SUM(amount_cents), 0)::bigint AS amount_cents
     FROM transactions
     WHERE user_id = $1
       AND type = 'expense'
       AND occurred_at >= $2::date
       AND occurred_at < $3::date
     GROUP BY category
     ORDER BY amount_cents DESC, category ASC`,
    [userId, startDate, endExclusive]
  );

  return result.rows.map((row) => ({
    category: row.category,
    amount_cents: toSafeCents(row.amount_cents),
  }));
}
