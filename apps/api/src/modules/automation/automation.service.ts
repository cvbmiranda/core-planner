import type {
  CreateRecurrenceRuleRequest,
  CreateReminderRequest,
  GenerateRecurrencesResponse,
  RecurrenceRule,
  Reminder,
  ReminderStatus,
  UpdateRecurrenceRuleRequest,
  UpdateReminderRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';
import { getUserTimeZone } from '../finance/finance-planning.repository.js';
import { getTodayPartsInTimeZone } from '../finance/finance.service.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import { sendEmail } from '../mail/mail.service.js';
import { findShoppingListByIdForUser } from '../shopping/shopping.repository.js';
import {
  createRecurrenceRuleForUser,
  createReminderForUser,
  deleteRecurrenceRuleForUser,
  deleteReminderForUser,
  findRecurrenceRulesByUser,
  findReminderByIdForUser,
  findRemindersByUser,
  generateOccurrenceAtomically,
  markReminderEmailSentForUser,
  updateRecurrenceRuleForUser,
  updateReminderForUser,
} from './automation.repository.js';

export class AutomationError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AutomationError';
  }
}

const MONTH_REGEX = /^(\d{4})-(\d{2})$/;

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Pure helper computing all YYYY-MM-DD occurrence dates for a recurrence rule
 * within [rangeStart, rangeEnd] (inclusive), clamping monthly day_of_month to the
 * last day of shorter months (e.g., 31 -> Feb 28 / Feb 29 / Apr 30).
 */
export function computeOccurrenceDatesInRange(
  rule: Pick<RecurrenceRule, 'frequency' | 'day_of_week' | 'day_of_month' | 'start_date'>,
  rangeStart: string,
  rangeEnd: string
): string[] {
  if (rangeEnd < rule.start_date || rangeEnd < rangeStart) {
    return [];
  }

  const effectiveStart = rule.start_date > rangeStart ? rule.start_date : rangeStart;
  const dates: string[] = [];

  if (rule.frequency === 'monthly') {
    const [startY, startM] = effectiveStart.split('-').map(Number);
    const [endY, endM] = rangeEnd.split('-').map(Number);
    const desiredDay = rule.day_of_month ?? Number(rule.start_date.slice(8, 10));

    let curOrd = startY * 12 + (startM - 1);
    const endOrd = endY * 12 + (endM - 1);

    while (curOrd <= endOrd) {
      const y = Math.floor(curOrd / 12);
      const m = (curOrd % 12) + 1;
      const maxDay = new Date(y, m, 0).getDate();
      const clampedDay = Math.min(Math.max(1, desiredDay), maxDay);
      const key = formatDateKey(y, m, clampedDay);
      if (key >= effectiveStart && key <= rangeEnd) {
        dates.push(key);
      }
      curOrd += 1;
    }

    return dates;
  }

  const [sy, sm, sd] = effectiveStart.split('-').map(Number);
  const [ey, em, ed] = rangeEnd.split('-').map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const limit = new Date(Date.UTC(ey, em - 1, ed));

  while (cursor <= limit) {
    const key = formatDateKey(
      cursor.getUTCFullYear(),
      cursor.getUTCMonth() + 1,
      cursor.getUTCDate()
    );
    if (rule.frequency === 'daily') {
      dates.push(key);
    } else if (rule.frequency === 'weekly') {
      const targetDow = rule.day_of_week ?? 1;
      if (cursor.getUTCDay() === targetDow) {
        dates.push(key);
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
}

export async function listRecurrenceRules(userId: string): Promise<RecurrenceRule[]> {
  return findRecurrenceRulesByUser(userId);
}

export async function createRecurrenceRule(
  userId: string,
  input: CreateRecurrenceRuleRequest
): Promise<RecurrenceRule> {
  if (!isValidCalendarDate(input.start_date)) {
    throw new AutomationError(400, 'Data inicial inválida. Use AAAA-MM-DD.');
  }

  if (input.kind === 'shopping_item') {
    if (input.shopping_list_id) {
      const list = await findShoppingListByIdForUser(input.shopping_list_id, userId);
      if (!list) {
        throw new AutomationError(404, 'Lista de compras não encontrada.');
      }
    }
  } else if (!input.amount_cents || input.amount_cents <= 0) {
    throw new AutomationError(400, 'Informe um valor em centavos maior que zero.');
  }

  return createRecurrenceRuleForUser(userId, input);
}

export async function updateRecurrenceRule(
  ruleId: string,
  userId: string,
  input: UpdateRecurrenceRuleRequest
): Promise<RecurrenceRule> {
  const updated = await updateRecurrenceRuleForUser(ruleId, userId, input);
  if (!updated) {
    throw new AutomationError(404, 'Regra de recorrência não encontrada.');
  }
  return updated;
}

export async function deleteRecurrenceRule(
  ruleId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteRecurrenceRuleForUser(ruleId, userId);
  if (!deleted) {
    throw new AutomationError(404, 'Regra de recorrência não encontrada.');
  }
}

export async function generateRecurrencesForMonth(
  userId: string,
  monthParam?: string
): Promise<GenerateRecurrencesResponse> {
  const timeZone = await getUserTimeZone(userId);
  let year: number;
  let month: number;

  if (monthParam) {
    const match = MONTH_REGEX.exec(monthParam);
    if (!match) {
      throw new AutomationError(400, 'Mês inválido. Use o formato AAAA-MM.');
    }
    year = Number(match[1]);
    month = Number(match[2]);
    if (month < 1 || month > 12) {
      throw new AutomationError(400, 'Mês inválido. Use um mês entre 01 e 12.');
    }
  } else {
    const today = getTodayPartsInTimeZone(timeZone);
    year = today.year;
    month = today.month;
  }

  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const rangeStart = formatDateKey(year, month, 1);
  const rangeEnd = formatDateKey(year, month, daysInMonth);

  const rules = (await findRecurrenceRulesByUser(userId)).filter((r) => r.active);
  let createdTransactions = 0;
  let createdShoppingItems = 0;
  let skippedCount = 0;

  for (const rule of rules) {
    const occurrenceDates = computeOccurrenceDatesInRange(rule, rangeStart, rangeEnd);
    for (const dateKey of occurrenceDates) {
      const outcome = await generateOccurrenceAtomically(userId, rule, dateKey);
      if (outcome === 'transaction') {
        createdTransactions += 1;
      } else if (outcome === 'shopping_item') {
        createdShoppingItems += 1;
      } else {
        skippedCount += 1;
      }
    }
  }

  return {
    month: monthKey,
    createdTransactions,
    createdShoppingItems,
    skippedCount,
  };
}

export async function listReminders(
  userId: string,
  status?: ReminderStatus
): Promise<Reminder[]> {
  return findRemindersByUser(userId, status);
}

export async function createReminder(
  userId: string,
  input: CreateReminderRequest
): Promise<Reminder> {
  if (!isValidCalendarDate(input.remind_date)) {
    throw new AutomationError(400, 'Data do lembrete inválida. Use AAAA-MM-DD.');
  }
  return createReminderForUser(userId, input);
}

export async function updateReminder(
  reminderId: string,
  userId: string,
  input: UpdateReminderRequest
): Promise<Reminder> {
  if (input.remind_date !== undefined && !isValidCalendarDate(input.remind_date)) {
    throw new AutomationError(400, 'Data do lembrete inválida. Use AAAA-MM-DD.');
  }
  const updated = await updateReminderForUser(reminderId, userId, input);
  if (!updated) {
    throw new AutomationError(404, 'Lembrete não encontrado.');
  }
  return updated;
}

export async function deleteReminder(reminderId: string, userId: string): Promise<void> {
  const deleted = await deleteReminderForUser(reminderId, userId);
  if (!deleted) {
    throw new AutomationError(404, 'Lembrete não encontrado.');
  }
}

export async function sendReminderEmail(
  reminderId: string,
  userId: string
): Promise<Reminder> {
  const reminder = await findReminderByIdForUser(reminderId, userId);
  if (!reminder) {
    throw new AutomationError(404, 'Lembrete não encontrado.');
  }

  const userRes = await pool.query<{ email: string; name: string }>(
    `SELECT email, name FROM users WHERE id = $1`,
    [userId]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new AutomationError(404, 'Usuário não encontrado.');
  }

  await sendEmail({
    to: user.email,
    subject: `Core Planner — Lembrete: ${reminder.title}`,
    text: [
      `Olá, ${user.name}.`,
      '',
      `Lembrete agendado: ${reminder.title}`,
      `Data e hora: ${reminder.remind_date} às ${reminder.remind_time}`,
      reminder.notes ? `Observações: ${reminder.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  const updated = await markReminderEmailSentForUser(reminderId, userId);
  if (!updated) {
    throw new AutomationError(404, 'Lembrete não encontrado.');
  }
  return updated;
}
