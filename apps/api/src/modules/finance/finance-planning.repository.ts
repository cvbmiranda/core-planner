import type {
  CreateFinanceBillRequest,
  CreateFinanceGoalRequest,
  CreateFinanceInvestmentRequest,
  FinanceBill,
  FinanceBillKind,
  FinanceCategoryLimit,
  FinanceGoal,
  FinanceGoalEntry,
  FinanceGoalEntryKind,
  FinanceGoalKind,
  FinanceInvestment,
  UpdateFinanceBillRequest,
  UpdateFinanceGoalRequest,
  UpdateFinanceInvestmentRequest,
  UpsertFinanceCategoryLimitRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

export class InsufficientGoalBalanceError extends Error {
  constructor() {
    super('Valor de retirada excede o saldo acumulado nesta meta.');
    this.name = 'InsufficientGoalBalanceError';
  }
}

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

interface GoalEntryRow {
  id: string;
  user_id: string;
  goal_id: string;
  kind: FinanceGoalEntryKind;
  amount_cents: string | number;
  note: string | null;
  created_at: Date;
}

interface BillRow {
  id: string;
  user_id: string;
  kind: FinanceBillKind;
  title: string;
  category: string;
  amount_cents: string | number;
  due_date: string;
  paid_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface InvestmentRow {
  id: string;
  user_id: string;
  name: string;
  category: string;
  invested_cents: string | number;
  current_cents: string | number;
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

function toGoalEntry(row: GoalEntryRow): FinanceGoalEntry {
  return {
    id: row.id,
    user_id: row.user_id,
    goal_id: row.goal_id,
    kind: row.kind,
    amount_cents: toSafeCents(row.amount_cents),
    note: row.note,
    created_at: row.created_at.toISOString(),
  };
}

function toBill(row: BillRow): FinanceBill {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind ?? 'payable',
    title: row.title,
    category: row.category,
    amount_cents: toSafeCents(row.amount_cents),
    due_date: row.due_date,
    paid_at: row.paid_at ? row.paid_at.toISOString() : null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toInvestment(row: InvestmentRow): FinanceInvestment {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    category: row.category,
    invested_cents: toSafeCents(row.invested_cents),
    current_cents: toSafeCents(row.current_cents),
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

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query<GoalRow>(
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

    const goal = toGoal(result.rows[0]);

    if (savedCents > 0) {
      await client.query(
        `INSERT INTO finance_goal_entries (user_id, goal_id, kind, amount_cents, note)
         VALUES ($1, $2, 'deposit', $3, 'Saldo inicial')`,
        [userId, goal.id, savedCents]
      );
    }

    await client.query('COMMIT');
    return goal;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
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

    if (input.withdraw_cents !== undefined && input.withdraw_cents > currentSaved) {
      await client.query('ROLLBACK');
      throw new InsufficientGoalBalanceError();
    }

    const nextKind = input.kind ?? existing.kind;
    const nextTitle = input.title ?? existing.title;
    const nextTarget = input.target_cents ?? currentTarget;
    let nextSaved = currentSaved;

    if (input.add_cents !== undefined) {
      nextSaved = currentSaved + input.add_cents;
    } else if (input.withdraw_cents !== undefined) {
      nextSaved = currentSaved - input.withdraw_cents;
    } else if (input.saved_cents !== undefined) {
      nextSaved = input.saved_cents;
    }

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

    if (input.add_cents !== undefined) {
      await client.query(
        `INSERT INTO finance_goal_entries (user_id, goal_id, kind, amount_cents, note)
         VALUES ($1, $2, 'deposit', $3, $4)`,
        [userId, goalId, input.add_cents, input.entry_note ?? null]
      );
    } else if (input.withdraw_cents !== undefined) {
      await client.query(
        `INSERT INTO finance_goal_entries (user_id, goal_id, kind, amount_cents, note)
         VALUES ($1, $2, 'withdraw', $3, $4)`,
        [userId, goalId, input.withdraw_cents, input.entry_note ?? null]
      );
    }

    await client.query('COMMIT');
    return updated.rows[0] ? toGoal(updated.rows[0]) : null;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function findGoalEntriesByGoalForUser(
  goalId: string,
  userId: string
): Promise<FinanceGoalEntry[] | null> {
  const owned = await pool.query<{ id: string }>(
    `SELECT id FROM finance_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  if (!owned.rows[0]) {
    return null;
  }

  const result = await pool.query<GoalEntryRow>(
    `SELECT id, user_id, goal_id, kind, amount_cents, note, created_at
     FROM finance_goal_entries
     WHERE goal_id = $1 AND user_id = $2
     ORDER BY created_at DESC`,
    [goalId, userId]
  );
  return result.rows.map(toGoalEntry);
}

export async function findAllGoalEntriesByUser(
  userId: string
): Promise<FinanceGoalEntry[]> {
  const result = await pool.query<GoalEntryRow>(
    `SELECT id, user_id, goal_id, kind, amount_cents, note, created_at
     FROM finance_goal_entries
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows.map(toGoalEntry);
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

// Bills
export async function findFinanceBillsByUser(userId: string): Promise<FinanceBill[]> {
  const result = await pool.query<BillRow>(
    `SELECT id, user_id, kind, title, category, amount_cents,
            TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
            paid_at, created_at, updated_at
     FROM finance_bills
     WHERE user_id = $1
     ORDER BY paid_at NULLS FIRST, due_date ASC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toBill);
}

export async function createFinanceBillForUser(
  userId: string,
  input: CreateFinanceBillRequest
): Promise<FinanceBill> {
  const result = await pool.query<BillRow>(
    `INSERT INTO finance_bills (user_id, kind, title, category, amount_cents, due_date)
     VALUES ($1, $2, $3, $4, $5, $6::date)
     RETURNING id, user_id, kind, title, category, amount_cents,
               TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
               paid_at, created_at, updated_at`,
    [
      userId,
      input.kind ?? 'payable',
      input.title,
      input.category,
      input.amount_cents,
      input.due_date,
    ]
  );
  return toBill(result.rows[0]);
}

export async function updateFinanceBillForUser(
  billId: string,
  userId: string,
  input: UpdateFinanceBillRequest
): Promise<FinanceBill | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.kind !== undefined) {
    values.push(input.kind);
    sets.push(`kind = $${values.length}`);
  }
  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.category !== undefined) {
    values.push(input.category);
    sets.push(`category = $${values.length}`);
  }
  if (input.amount_cents !== undefined) {
    values.push(input.amount_cents);
    sets.push(`amount_cents = $${values.length}`);
  }
  if (input.due_date !== undefined) {
    values.push(input.due_date);
    sets.push(`due_date = $${values.length}::date`);
  }
  if (input.paid !== undefined) {
    sets.push(input.paid ? 'paid_at = COALESCE(paid_at, NOW())' : 'paid_at = NULL');
  }

  if (sets.length === 0) {
    const existing = await pool.query<BillRow>(
      `SELECT id, user_id, kind, title, category, amount_cents,
              TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
              paid_at, created_at, updated_at
       FROM finance_bills
       WHERE id = $1 AND user_id = $2`,
      [billId, userId]
    );
    return existing.rows[0] ? toBill(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(billId, userId);

  const result = await pool.query<BillRow>(
    `UPDATE finance_bills
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, kind, title, category, amount_cents,
               TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
               paid_at, created_at, updated_at`,
    values
  );
  return result.rows[0] ? toBill(result.rows[0]) : null;
}

export async function deleteFinanceBillForUser(
  billId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM finance_bills
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [billId, userId]
  );
  return result.rowCount === 1;
}

// Investments
export async function findFinanceInvestmentsByUser(
  userId: string
): Promise<FinanceInvestment[]> {
  const result = await pool.query<InvestmentRow>(
    `SELECT id, user_id, name, category, invested_cents, current_cents, created_at, updated_at
     FROM finance_investments
     WHERE user_id = $1
     ORDER BY current_cents DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toInvestment);
}

export async function createFinanceInvestmentForUser(
  userId: string,
  input: CreateFinanceInvestmentRequest
): Promise<FinanceInvestment> {
  const result = await pool.query<InvestmentRow>(
    `INSERT INTO finance_investments (user_id, name, category, invested_cents, current_cents)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, name, category, invested_cents, current_cents, created_at, updated_at`,
    [userId, input.name, input.category, input.invested_cents, input.current_cents]
  );
  return toInvestment(result.rows[0]);
}

export async function updateFinanceInvestmentForUser(
  investmentId: string,
  userId: string,
  input: UpdateFinanceInvestmentRequest
): Promise<FinanceInvestment | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (input.category !== undefined) {
    values.push(input.category);
    sets.push(`category = $${values.length}`);
  }
  if (input.invested_cents !== undefined) {
    values.push(input.invested_cents);
    sets.push(`invested_cents = $${values.length}`);
  }
  if (input.current_cents !== undefined) {
    values.push(input.current_cents);
    sets.push(`current_cents = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<InvestmentRow>(
      `SELECT id, user_id, name, category, invested_cents, current_cents, created_at, updated_at
       FROM finance_investments
       WHERE id = $1 AND user_id = $2`,
      [investmentId, userId]
    );
    return existing.rows[0] ? toInvestment(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(investmentId, userId);

  const result = await pool.query<InvestmentRow>(
    `UPDATE finance_investments
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, name, category, invested_cents, current_cents, created_at, updated_at`,
    values
  );
  return result.rows[0] ? toInvestment(result.rows[0]) : null;
}

export async function deleteFinanceInvestmentForUser(
  investmentId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM finance_investments
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [investmentId, userId]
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
