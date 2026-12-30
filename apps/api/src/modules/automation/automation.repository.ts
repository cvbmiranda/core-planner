import type {
  CreateRecurrenceRuleRequest,
  CreateReminderRequest,
  RecurrenceFrequency,
  RecurrenceKind,
  RecurrenceOccurrence,
  RecurrenceRule,
  Reminder,
  ReminderChannel,
  ReminderModule,
  ReminderStatus,
  UpdateRecurrenceRuleRequest,
  UpdateReminderRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';
import { toSafeCents } from '../finance/finance.repository.js';

interface RecurrenceRuleRow {
  id: string;
  user_id: string;
  kind: RecurrenceKind;
  title: string;
  category: string;
  amount_cents: string | number | null;
  quantity: string | null;
  shopping_list_id: string | null;
  frequency: RecurrenceFrequency;
  day_of_week: number | null;
  day_of_month: number | null;
  start_date: string;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

interface RecurrenceOccurrenceRow {
  id: string;
  user_id: string;
  rule_id: string;
  occurrence_date: string;
  generated_transaction_id: string | null;
  generated_shopping_item_id: string | null;
  created_at: Date;
}

interface ReminderRow {
  id: string;
  user_id: string;
  module: ReminderModule;
  title: string;
  notes: string | null;
  remind_date: string;
  remind_time: string;
  channel: ReminderChannel;
  status: ReminderStatus;
  email_sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

function toRecurrenceRule(row: RecurrenceRuleRow): RecurrenceRule {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    amount_cents: row.amount_cents === null ? null : toSafeCents(row.amount_cents),
    quantity: row.quantity,
    shopping_list_id: row.shopping_list_id,
    frequency: row.frequency,
    day_of_week: row.day_of_week === null ? null : Number(row.day_of_week),
    day_of_month: row.day_of_month === null ? null : Number(row.day_of_month),
    start_date: row.start_date,
    active: row.active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toOccurrence(row: RecurrenceOccurrenceRow): RecurrenceOccurrence {
  return {
    id: row.id,
    user_id: row.user_id,
    rule_id: row.rule_id,
    occurrence_date: row.occurrence_date,
    generated_transaction_id: row.generated_transaction_id,
    generated_shopping_item_id: row.generated_shopping_item_id,
    created_at: row.created_at.toISOString(),
  };
}

function toReminder(row: ReminderRow): Reminder {
  return {
    id: row.id,
    user_id: row.user_id,
    module: row.module,
    title: row.title,
    notes: row.notes,
    remind_date: row.remind_date,
    remind_time: row.remind_time,
    channel: row.channel,
    status: row.status,
    email_sent_at: row.email_sent_at ? row.email_sent_at.toISOString() : null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findRecurrenceRulesByUser(
  userId: string
): Promise<RecurrenceRule[]> {
  const result = await pool.query<RecurrenceRuleRow>(
    `SELECT id, user_id, kind, title, category, amount_cents, quantity,
            shopping_list_id, frequency, day_of_week, day_of_month,
            TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
            active, created_at, updated_at
     FROM recurrence_rules
     WHERE user_id = $1
     ORDER BY active DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toRecurrenceRule);
}

export async function createRecurrenceRuleForUser(
  userId: string,
  input: CreateRecurrenceRuleRequest
): Promise<RecurrenceRule> {
  const result = await pool.query<RecurrenceRuleRow>(
    `INSERT INTO recurrence_rules (
       user_id, kind, title, category, amount_cents, quantity,
       shopping_list_id, frequency, day_of_week, day_of_month, start_date
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::date)
     RETURNING id, user_id, kind, title, category, amount_cents, quantity,
               shopping_list_id, frequency, day_of_week, day_of_month,
               TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
               active, created_at, updated_at`,
    [
      userId,
      input.kind,
      input.title,
      input.category,
      input.kind === 'shopping_item' ? null : (input.amount_cents ?? null),
      input.kind === 'shopping_item' ? (input.quantity ?? '1') : null,
      input.kind === 'shopping_item' ? (input.shopping_list_id ?? null) : null,
      input.frequency,
      input.frequency === 'weekly' ? (input.day_of_week ?? 1) : null,
      input.frequency === 'monthly' ? (input.day_of_month ?? 1) : null,
      input.start_date,
    ]
  );
  return toRecurrenceRule(result.rows[0]);
}

export async function updateRecurrenceRuleForUser(
  ruleId: string,
  userId: string,
  input: UpdateRecurrenceRuleRequest
): Promise<RecurrenceRule | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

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
  if (input.quantity !== undefined) {
    values.push(input.quantity);
    sets.push(`quantity = $${values.length}`);
  }
  if (input.frequency !== undefined) {
    values.push(input.frequency);
    sets.push(`frequency = $${values.length}`);
  }
  if (input.day_of_week !== undefined) {
    values.push(input.day_of_week);
    sets.push(`day_of_week = $${values.length}`);
  }
  if (input.day_of_month !== undefined) {
    values.push(input.day_of_month);
    sets.push(`day_of_month = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    sets.push(`active = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<RecurrenceRuleRow>(
      `SELECT id, user_id, kind, title, category, amount_cents, quantity,
              shopping_list_id, frequency, day_of_week, day_of_month,
              TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
              active, created_at, updated_at
       FROM recurrence_rules
       WHERE id = $1 AND user_id = $2`,
      [ruleId, userId]
    );
    return existing.rows[0] ? toRecurrenceRule(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(ruleId, userId);

  const result = await pool.query<RecurrenceRuleRow>(
    `UPDATE recurrence_rules
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, kind, title, category, amount_cents, quantity,
               shopping_list_id, frequency, day_of_week, day_of_month,
               TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
               active, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toRecurrenceRule(result.rows[0]) : null;
}

export async function deleteRecurrenceRuleForUser(
  ruleId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM recurrence_rules
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [ruleId, userId]
  );
  return result.rowCount === 1;
}

export async function findRecurrenceOccurrencesByUser(
  userId: string
): Promise<RecurrenceOccurrence[]> {
  const result = await pool.query<RecurrenceOccurrenceRow>(
    `SELECT id, user_id, rule_id,
            TO_CHAR(occurrence_date, 'YYYY-MM-DD') AS occurrence_date,
            generated_transaction_id, generated_shopping_item_id, created_at
     FROM recurrence_occurrences
     WHERE user_id = $1
     ORDER BY occurrence_date DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toOccurrence);
}

/**
 * Atomically claims (rule_id, occurrence_date) via UNIQUE constraint and creates
 * the corresponding transaction or shopping item only if it has not been generated yet.
 */
export async function generateOccurrenceAtomically(
  userId: string,
  rule: RecurrenceRule,
  occurrenceDate: string
): Promise<'transaction' | 'shopping_item' | 'skipped'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const claimed = await client.query<{ id: string }>(
      `INSERT INTO recurrence_occurrences (user_id, rule_id, occurrence_date)
       VALUES ($1, $2, $3::date)
       ON CONFLICT (rule_id, occurrence_date) DO NOTHING
       RETURNING id`,
      [userId, rule.id, occurrenceDate]
    );

    if (claimed.rowCount !== 1) {
      await client.query('ROLLBACK');
      return 'skipped';
    }

    const occurrenceId = claimed.rows[0].id;

    if (rule.kind === 'finance_income' || rule.kind === 'finance_expense') {
      const txType = rule.kind === 'finance_income' ? 'income' : 'expense';
      const txRes = await client.query<{ id: string }>(
        `INSERT INTO transactions (user_id, type, category, description, amount_cents, occurred_at)
         VALUES ($1, $2, $3, $4, $5, $6::date)
         RETURNING id`,
        [userId, txType, rule.category, rule.title, rule.amount_cents, occurrenceDate]
      );
      await client.query(
        `UPDATE recurrence_occurrences
         SET generated_transaction_id = $1
         WHERE id = $2`,
        [txRes.rows[0].id, occurrenceId]
      );
      await client.query('COMMIT');
      return 'transaction';
    }

    // shopping_item
    let targetListId = rule.shopping_list_id;
    if (targetListId) {
      const checkList = await client.query<{ id: string }>(
        `SELECT id FROM shopping_lists WHERE id = $1 AND user_id = $2`,
        [targetListId, userId]
      );
      if (checkList.rowCount !== 1) {
        targetListId = null;
      }
    }

    if (!targetListId) {
      const firstList = await client.query<{ id: string }>(
        `SELECT id FROM shopping_lists WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1`,
        [userId]
      );
      if (firstList.rows[0]) {
        targetListId = firstList.rows[0].id;
      } else {
        const createdList = await client.query<{ id: string }>(
          `INSERT INTO shopping_lists (user_id, title)
           VALUES ($1, 'Mercado')
           RETURNING id`,
          [userId]
        );
        targetListId = createdList.rows[0].id;
      }
    }

    const itemRes = await client.query<{ id: string }>(
      `INSERT INTO shopping_items (list_id, user_id, name, category, quantity)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [targetListId, userId, rule.title, rule.category, rule.quantity ?? '1']
    );

    await client.query(
      `UPDATE recurrence_occurrences
       SET generated_shopping_item_id = $1
       WHERE id = $2`,
      [itemRes.rows[0].id, occurrenceId]
    );

    await client.query('COMMIT');
    return 'shopping_item';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function findRemindersByUser(
  userId: string,
  status?: ReminderStatus
): Promise<Reminder[]> {
  const result = await pool.query<ReminderRow>(
    status
      ? `SELECT id, user_id, module, title, notes,
                TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
                remind_time, channel, status, email_sent_at, created_at, updated_at
         FROM reminders
         WHERE user_id = $1 AND status = $2
         ORDER BY remind_date ASC, remind_time ASC, created_at DESC`
      : `SELECT id, user_id, module, title, notes,
                TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
                remind_time, channel, status, email_sent_at, created_at, updated_at
         FROM reminders
         WHERE user_id = $1
         ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'done' THEN 1 ELSE 2 END,
                  remind_date ASC, remind_time ASC`,
    status ? [userId, status] : [userId]
  );
  return result.rows.map(toReminder);
}

export async function findReminderByIdForUser(
  reminderId: string,
  userId: string
): Promise<Reminder | null> {
  const result = await pool.query<ReminderRow>(
    `SELECT id, user_id, module, title, notes,
            TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
            remind_time, channel, status, email_sent_at, created_at, updated_at
     FROM reminders
     WHERE id = $1 AND user_id = $2`,
    [reminderId, userId]
  );
  return result.rows[0] ? toReminder(result.rows[0]) : null;
}

export async function createReminderForUser(
  userId: string,
  input: CreateReminderRequest
): Promise<Reminder> {
  const result = await pool.query<ReminderRow>(
    `INSERT INTO reminders (user_id, module, title, notes, remind_date, remind_time, channel)
     VALUES ($1, $2, $3, $4, $5::date, $6, $7)
     RETURNING id, user_id, module, title, notes,
               TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
               remind_time, channel, status, email_sent_at, created_at, updated_at`,
    [
      userId,
      input.module,
      input.title,
      input.notes ?? null,
      input.remind_date,
      input.remind_time ?? '09:00',
      input.channel ?? 'in_app',
    ]
  );
  return toReminder(result.rows[0]);
}

export async function updateReminderForUser(
  reminderId: string,
  userId: string,
  input: UpdateReminderRequest
): Promise<Reminder | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.module !== undefined) {
    values.push(input.module);
    sets.push(`module = $${values.length}`);
  }
  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.notes !== undefined) {
    values.push(input.notes);
    sets.push(`notes = $${values.length}`);
  }
  if (input.remind_date !== undefined) {
    values.push(input.remind_date);
    sets.push(`remind_date = $${values.length}::date`);
  }
  if (input.remind_time !== undefined) {
    values.push(input.remind_time);
    sets.push(`remind_time = $${values.length}`);
  }
  if (input.channel !== undefined) {
    values.push(input.channel);
    sets.push(`channel = $${values.length}`);
  }
  if (input.status !== undefined) {
    values.push(input.status);
    sets.push(`status = $${values.length}`);
  }

  if (sets.length === 0) {
    return findReminderByIdForUser(reminderId, userId);
  }

  sets.push('updated_at = NOW()');
  values.push(reminderId, userId);

  const result = await pool.query<ReminderRow>(
    `UPDATE reminders
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, module, title, notes,
               TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
               remind_time, channel, status, email_sent_at, created_at, updated_at`,
    values
  );
  return result.rows[0] ? toReminder(result.rows[0]) : null;
}

export async function markReminderEmailSentForUser(
  reminderId: string,
  userId: string
): Promise<Reminder | null> {
  const result = await pool.query<ReminderRow>(
    `UPDATE reminders
     SET email_sent_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, module, title, notes,
               TO_CHAR(remind_date, 'YYYY-MM-DD') AS remind_date,
               remind_time, channel, status, email_sent_at, created_at, updated_at`,
    [reminderId, userId]
  );
  return result.rows[0] ? toReminder(result.rows[0]) : null;
}

export async function deleteReminderForUser(
  reminderId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM reminders
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [reminderId, userId]
  );
  return result.rowCount === 1;
}
