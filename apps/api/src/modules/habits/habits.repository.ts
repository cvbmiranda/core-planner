import type {
  CreateHabitRequest,
  Habit,
  HabitColor,
  HabitLog,
  UpdateHabitRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface HabitRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  days_mask: number;
  color: HabitColor;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

interface HabitLogRow {
  id: string;
  habit_id: string;
  user_id: string;
  log_date: string;
  completed: boolean;
  created_at: Date;
  updated_at: Date;
}

function toHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description,
    days_mask: Number(row.days_mask),
    color: row.color,
    active: row.active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toHabitLog(row: HabitLogRow): HabitLog {
  return {
    id: row.id,
    habit_id: row.habit_id,
    user_id: row.user_id,
    log_date: row.log_date,
    completed: row.completed,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findHabitsByUser(
  userId: string,
  includeInactive = false
): Promise<Habit[]> {
  const result = await pool.query<HabitRow>(
    includeInactive
      ? `SELECT id, user_id, title, description, days_mask, color, active, created_at, updated_at
         FROM habits
         WHERE user_id = $1
         ORDER BY created_at ASC`
      : `SELECT id, user_id, title, description, days_mask, color, active, created_at, updated_at
         FROM habits
         WHERE user_id = $1 AND active = TRUE
         ORDER BY created_at ASC`,
    [userId]
  );

  return result.rows.map(toHabit);
}

export async function findHabitByIdForUser(
  habitId: string,
  userId: string
): Promise<Habit | null> {
  const result = await pool.query<HabitRow>(
    `SELECT id, user_id, title, description, days_mask, color, active, created_at, updated_at
     FROM habits
     WHERE id = $1 AND user_id = $2`,
    [habitId, userId]
  );

  return result.rows[0] ? toHabit(result.rows[0]) : null;
}

export async function createHabitForUser(
  userId: string,
  input: Required<Pick<CreateHabitRequest, 'title' | 'days_mask' | 'color'>> & {
    description: string | null;
  }
): Promise<Habit> {
  const result = await pool.query<HabitRow>(
    `INSERT INTO habits (user_id, title, description, days_mask, color)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, title, description, days_mask, color, active, created_at, updated_at`,
    [userId, input.title, input.description, input.days_mask, input.color]
  );

  return toHabit(result.rows[0]);
}

export async function updateHabitForUser(
  habitId: string,
  userId: string,
  input: UpdateHabitRequest
): Promise<Habit | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.description !== undefined) {
    values.push(input.description);
    sets.push(`description = $${values.length}`);
  }
  if (input.days_mask !== undefined) {
    values.push(input.days_mask);
    sets.push(`days_mask = $${values.length}`);
  }
  if (input.color !== undefined) {
    values.push(input.color);
    sets.push(`color = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    sets.push(`active = $${values.length}`);
  }

  if (sets.length === 0) {
    return findHabitByIdForUser(habitId, userId);
  }

  sets.push('updated_at = NOW()');
  values.push(habitId, userId);

  const result = await pool.query<HabitRow>(
    `UPDATE habits
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, title, description, days_mask, color, active, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toHabit(result.rows[0]) : null;
}

export async function deleteHabitForUser(
  habitId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM habits
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [habitId, userId]
  );

  return result.rowCount === 1;
}

export async function findHabitLogsByUser(
  userId: string,
  from?: string,
  to?: string
): Promise<HabitLog[]> {
  const conditions = ['user_id = $1'];
  const values: unknown[] = [userId];

  if (from) {
    values.push(from);
    conditions.push(`log_date >= $${values.length}::date`);
  }
  if (to) {
    values.push(to);
    conditions.push(`log_date <= $${values.length}::date`);
  }

  const result = await pool.query<HabitLogRow>(
    `SELECT id, habit_id, user_id, TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
            completed, created_at, updated_at
     FROM habit_logs
     WHERE ${conditions.join(' AND ')}
     ORDER BY log_date ASC, created_at ASC`,
    values
  );

  return result.rows.map(toHabitLog);
}

export async function upsertHabitLogForUser(
  habitId: string,
  userId: string,
  logDate: string,
  completed?: boolean
): Promise<HabitLog | null> {
  const habit = await findHabitByIdForUser(habitId, userId);
  if (!habit) {
    return null;
  }

  if (completed === undefined) {
    const result = await pool.query<HabitLogRow>(
      `INSERT INTO habit_logs (habit_id, user_id, log_date, completed)
       VALUES ($1, $2, $3::date, TRUE)
       ON CONFLICT (habit_id, log_date)
       DO UPDATE SET completed = NOT habit_logs.completed, updated_at = NOW()
       RETURNING id, habit_id, user_id, TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
                 completed, created_at, updated_at`,
      [habitId, userId, logDate]
    );
    return toHabitLog(result.rows[0]);
  }

  const result = await pool.query<HabitLogRow>(
    `INSERT INTO habit_logs (habit_id, user_id, log_date, completed)
     VALUES ($1, $2, $3::date, $4)
     ON CONFLICT (habit_id, log_date)
     DO UPDATE SET completed = EXCLUDED.completed, updated_at = NOW()
     RETURNING id, habit_id, user_id, TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
               completed, created_at, updated_at`,
    [habitId, userId, logDate, completed]
  );

  return toHabitLog(result.rows[0]);
}
