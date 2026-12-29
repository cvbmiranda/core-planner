import type {
  CreateFinanceGoalRequest,
  FinanceCategoryLimit,
  FinanceGoal,
  FinanceGoalKind,
  UpdateFinanceGoalRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface LimitRow {
  id: string;
  user_id: string;
  category: string;
  monthly_limit_cents: string | number;
  created_at: Date;
  updated_at: Date;
}

interface GoalRow {
  id: string;
  user_id: string;
  kind: FinanceGoalKind;
  title: string;
  target_cents: string | number;
  saved_cents: string | number;
  target_date: string | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toSafeCents(value: string | number | null | undefined): number {
  const num = Number(value ?? 0);
  if (!Number.isSafeInteger(num)) {
    throw new Error('Valor monetário excede o limite seguro.');
  }
  return num;
}

function toLimit(row: LimitRow): FinanceCategoryLimit {
  return {
    id: row.id,
    user_id: row.user_id,
    category: row.category,
    monthly_limit_cents: toSafeCents(row.monthly_limit_cents),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toGoal(row: GoalRow): FinanceGoal {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind,
    title: row.title,
    target_cents: toSafeCents(row.target_cents),
    saved_cents: toSafeCents(row.saved_cents),
    target_date: row.target_date,
    completed_at: row.completed_at ? row.completed_at.toISOString() : null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findCategoryLimitsByUser(
  userId: string
): Promise<FinanceCategoryLimit[]> {
  const result = await pool.query<LimitRow>(
    `SELECT id, user_id, category, monthly_limit_cents, created_at, updated_at
     FROM finance_category_limits
     WHERE user_id = $1
     ORDER BY category ASC`,
    [userId]
  );

  return result.rows.map(toLimit);
}

export async function upsertCategoryLimitForUser(
  userId: string,
  input: UpsertFinanceCategoryLimitRequest
): Promise<FinanceCategoryLimit> {
  const result = await pool.query<LimitRow>(
    `INSERT INTO finance_category_limits (user_id, category, monthly_limit_cents)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, category)
     DO UPDATE SET monthly_limit_cents = EXCLUDED.monthly_limit_cents,
                   updated_at = NOW()
     RETURNING id, user_id, category, monthly_limit_cents, created_at, updated_at`,
    [userId, input.category, input.monthly_limit_cents]
  );

  return toLimit(result.rows[0]);
}

export async function deleteCategoryLimitForUser(
  limitId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM finance_category_limits
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [limitId, userId]
  );

  return result.rowCount === 1;
}

export async function findFinanceGoalsByUser(userId: string): Promise<FinanceGoal[]> {
  const result = await pool.query<GoalRow>(
    `SELECT id, user_id, kind, title, target_cents, saved_cents,
            TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
            completed_at, created_at, updated_at
     FROM finance_goals
     WHERE user_id = $1
     ORDER BY completed_at NULLS FIRST, created_at DESC`,
    [userId]
  );

  return result.rows.map(toGoal);
}

export async function createFinanceGoalForUser(
  userId: string,
  input: CreateFinanceGoalRequest
): Promise<FinanceGoal> {
  const savedCents = input.saved_cents ?? 0;
  const isCompleted = savedCents >= input.target_cents;

  const result = await pool.query<GoalRow>(
    `INSERT INTO finance_goals (user_id, kind, title, target_cents, saved_cents, target_date, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6::date, $7)
     RETURNING id, user_id, kind, title, target_cents, saved_cents,
               TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
               completed_at, created_at, updated_at`,
    [
      userId,
      input.kind,
      input.title,
      input.target_cents,
      savedCents,
      input.target_date ?? null,
      isCompleted ? new Date() : null,
    ]
  );

  return toGoal(result.rows[0]);
}

export async function updateFinanceGoalForUser(
  goalId: string,
  userId: string,
  input: UpdateFinanceGoalRequest
): Promise<FinanceGoal | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const found = await client.query<GoalRow>(
      `SELECT id, user_id, kind, title, target_cents, saved_cents,
              TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
              completed_at, created_at, updated_at
       FROM finance_goals
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [goalId, userId]
    );

    const existing = found.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      return null;
    }

    const currentTarget = toSafeCents(existing.target_cents);
    const currentSaved = toSafeCents(existing.saved_cents);

    const nextKind = input.kind ?? existing.kind;
    const nextTitle = input.title ?? existing.title;
    const nextTarget = input.target_cents ?? currentTarget;
    const nextSaved =
      input.add_cents !== undefined
        ? currentSaved + input.add_cents
        : (input.saved_cents ?? currentSaved);
    const nextTargetDate =
      input.target_date !== undefined ? input.target_date : existing.target_date;

    if (!Number.isSafeInteger(nextSaved) || nextSaved < 0) {
      await client.query('ROLLBACK');
      throw new Error('Valor acumulado da meta excede o limite seguro.');
    }

    const nextCompletedAt =
      nextSaved >= nextTarget ? (existing.completed_at ?? new Date()) : null;

    const updated = await client.query<GoalRow>(
      `UPDATE finance_goals
       SET kind = $1,
           title = $2,
           target_cents = $3,
           saved_cents = $4,
           target_date = $5::date,
           completed_at = $6,
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8
       RETURNING id, user_id, kind, title, target_cents, saved_cents,
                 TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
                 completed_at, created_at, updated_at`,
      [
        nextKind,
        nextTitle,
        nextTarget,
        nextSaved,
        nextTargetDate,
        nextCompletedAt,
        goalId,
        userId,
      ]
    );

    await client.query('COMMIT');
    return updated.rows[0] ? toGoal(updated.rows[0]) : null;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteFinanceGoalForUser(
  goalId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM finance_goals
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [goalId, userId]
  );

  return result.rowCount === 1;
}

export async function getUserTimeZone(userId: string): Promise<string> {
  const result = await pool.query<{ timezone: string | null }>(
    `SELECT timezone FROM users WHERE id = $1`,
    [userId]
  );
  return result.rows[0]?.timezone || 'America/Sao_Paulo';
}
