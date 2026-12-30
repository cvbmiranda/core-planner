import { randomUUID } from 'node:crypto';
import type {
  CategorizationRuleDirection,
  CreateCategorizationRuleRequest,
  FinanceCategorizationRule,
  ImportCommitItem,
  ImportCommitResponse,
  UpdateCategorizationRuleRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface RuleRow {
  id: string;
  user_id: string;
  pattern: string;
  direction: CategorizationRuleDirection;
  category: string;
  priority: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

function toRule(row: RuleRow): FinanceCategorizationRule {
  return {
    id: row.id,
    user_id: row.user_id,
    pattern: row.pattern,
    direction: row.direction,
    category: row.category,
    priority: Number(row.priority),
    active: row.active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findCategorizationRulesByUser(
  userId: string
): Promise<FinanceCategorizationRule[]> {
  const result = await pool.query<RuleRow>(
    `SELECT id, user_id, pattern, direction, category, priority, active, created_at, updated_at
     FROM finance_categorization_rules
     WHERE user_id = $1
     ORDER BY priority ASC, created_at ASC`,
    [userId]
  );
  return result.rows.map(toRule);
}

export async function createCategorizationRuleForUser(
  userId: string,
  input: CreateCategorizationRuleRequest
): Promise<FinanceCategorizationRule> {
  const result = await pool.query<RuleRow>(
    `INSERT INTO finance_categorization_rules (user_id, pattern, direction, category, priority)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, pattern, direction, category, priority, active, created_at, updated_at`,
    [
      userId,
      input.pattern,
      input.direction ?? 'any',
      input.category,
      input.priority ?? 100,
    ]
  );
  return toRule(result.rows[0]);
}

export async function updateCategorizationRuleForUser(
  ruleId: string,
  userId: string,
  input: UpdateCategorizationRuleRequest
): Promise<FinanceCategorizationRule | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.pattern !== undefined) {
    values.push(input.pattern);
    sets.push(`pattern = $${values.length}`);
  }
  if (input.direction !== undefined) {
    values.push(input.direction);
    sets.push(`direction = $${values.length}`);
  }
  if (input.category !== undefined) {
    values.push(input.category);
    sets.push(`category = $${values.length}`);
  }
  if (input.priority !== undefined) {
    values.push(input.priority);
    sets.push(`priority = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    sets.push(`active = $${values.length}`);
  }

  if (sets.length === 0) {
    const found = await pool.query<RuleRow>(
      `SELECT id, user_id, pattern, direction, category, priority, active, created_at, updated_at
       FROM finance_categorization_rules
       WHERE id = $1 AND user_id = $2`,
      [ruleId, userId]
    );
    return found.rows[0] ? toRule(found.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(ruleId, userId);

  const result = await pool.query<RuleRow>(
    `UPDATE finance_categorization_rules
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, pattern, direction, category, priority, active, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toRule(result.rows[0]) : null;
}

export async function deleteCategorizationRuleForUser(
  ruleId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM finance_categorization_rules
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [ruleId, userId]
  );
  return result.rowCount === 1;
}

export async function findExistingImportHashesForUser(
  userId: string,
  hashes: string[]
): Promise<Set<string>> {
  if (hashes.length === 0) {
    return new Set();
  }
  const result = await pool.query<{ import_dedup_hash: string }>(
    `SELECT import_dedup_hash
     FROM transactions
     WHERE user_id = $1 AND import_dedup_hash = ANY($2::text[])`,
    [userId, hashes]
  );
  return new Set(result.rows.map((r) => r.import_dedup_hash));
}

export async function commitImportedTransactionsForUser(
  userId: string,
  items: ImportCommitItem[]
): Promise<ImportCommitResponse> {
  const batchId = randomUUID();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    let importedCount = 0;
    let skippedDuplicates = 0;

    for (const item of items) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO transactions (
           user_id, type, category, description, amount_cents, occurred_at,
           import_batch_id, import_dedup_hash
         )
         VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8)
         ON CONFLICT (user_id, import_dedup_hash) WHERE import_dedup_hash IS NOT NULL
         DO NOTHING
         RETURNING id`,
        [
          userId,
          item.type,
          item.category,
          item.description,
          item.amount_cents,
          item.occurred_at,
          batchId,
          item.dedup_hash,
        ]
      );
      if (res.rowCount === 1) {
        importedCount += 1;
      } else {
        skippedDuplicates += 1;
      }
    }

    await client.query('COMMIT');
    return { batchId, importedCount, skippedDuplicates };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
