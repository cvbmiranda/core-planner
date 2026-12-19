import type {
  CreateHabitRequest,
  Habit,
  HabitLog,
  UpdateHabitRequest,
} from '@core-planner/shared-types';
import {
  createHabitForUser,
  deleteHabitForUser,
  findHabitLogsByUser,
  findHabitsByUser,
  updateHabitForUser,
  upsertHabitLogForUser,
} from './habits.repository.js';

export class HabitError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'HabitError';
  }
}

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidCalendarDate(dateStr: string): boolean {
  const match = DATE_REGEX.exec(dateStr);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export async function listHabits(
  userId: string,
  includeInactive = false
): Promise<Habit[]> {
  return findHabitsByUser(userId, includeInactive);
}

export async function createHabit(
  userId: string,
  input: CreateHabitRequest
): Promise<Habit> {
  return createHabitForUser(userId, {
    title: input.title.trim(),
    description: input.description ? input.description.trim() : null,
    days_mask: input.days_mask ?? 127,
    color: input.color ?? 'indigo',
  });
}

export async function updateHabit(
  habitId: string,
  userId: string,
  input: UpdateHabitRequest
): Promise<Habit> {
  const updated = await updateHabitForUser(habitId, userId, {
    ...input,
    title: input.title !== undefined ? input.title.trim() : undefined,
    description:
      input.description !== undefined
        ? input.description
          ? input.description.trim()
          : null
        : undefined,
  });

  if (!updated) {
    throw new HabitError(404, 'Habit not found.');
  }

  return updated;
}

export async function deleteHabit(habitId: string, userId: string): Promise<void> {
  const deleted = await deleteHabitForUser(habitId, userId);
  if (!deleted) {
    throw new HabitError(404, 'Habit not found.');
  }
}

export async function listHabitLogs(
  userId: string,
  from?: string,
  to?: string
): Promise<HabitLog[]> {
  if (from && !isValidCalendarDate(from)) {
    throw new HabitError(400, 'Invalid "from" date. Expected YYYY-MM-DD.');
  }
  if (to && !isValidCalendarDate(to)) {
    throw new HabitError(400, 'Invalid "to" date. Expected YYYY-MM-DD.');
  }
  if (from && to && from > to) {
    throw new HabitError(400, '"from" date must be before or equal to "to" date.');
  }

  return findHabitLogsByUser(userId, from, to);
}

export async function upsertHabitLog(
  habitId: string,
  userId: string,
  logDate: string,
  completed?: boolean
): Promise<HabitLog> {
  if (!isValidCalendarDate(logDate)) {
    throw new HabitError(400, 'Invalid date. Expected a valid YYYY-MM-DD calendar date.');
  }

  const log = await upsertHabitLogForUser(habitId, userId, logDate, completed);
  if (!log) {
    throw new HabitError(404, 'Habit not found.');
  }

  return log;
}
