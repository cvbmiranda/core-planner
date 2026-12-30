import type {
  CreateFocusSessionRequest,
  CreateUrgentTaskRequest,
  DailyCheckin,
  FocusSession,
  UpdateUrgentTaskRequest,
  UpsertDailyCheckinRequest,
  UrgentTask,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createFocusSessionForUser,
  createUrgentTaskForUser,
  deleteUrgentTaskForUser,
  findDailyCheckinByDate,
  findDailyCheckinsByUser,
  findFocusSessionsByUser,
  findUrgentTasksByUser,
  updateUrgentTaskForUser,
  upsertDailyCheckinForUser,
} from './focus.repository.js';

export class FocusError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'FocusError';
  }
}

export async function listFocusSessions(
  userId: string,
  date?: string
): Promise<FocusSession[]> {
  if (date !== undefined && !isValidCalendarDate(date)) {
    throw new FocusError(400, 'Data inválida. Use o formato YYYY-MM-DD.');
  }
  return findFocusSessionsByUser(userId, date);
}

export async function createFocusSession(
  userId: string,
  input: CreateFocusSessionRequest
): Promise<FocusSession> {
  if (!isValidCalendarDate(input.session_date)) {
    throw new FocusError(400, 'Data da sessão inválida. Use o formato YYYY-MM-DD.');
  }

  return createFocusSessionForUser(userId, {
    label: input.label?.trim() || 'Sessão de foco',
    duration_minutes: input.duration_minutes,
    session_date: input.session_date,
  });
}

export async function listUrgentTasks(userId: string): Promise<UrgentTask[]> {
  return findUrgentTasksByUser(userId);
}

export async function createUrgentTask(
  userId: string,
  input: CreateUrgentTaskRequest
): Promise<UrgentTask> {
  if (input.due_date && !isValidCalendarDate(input.due_date)) {
    throw new FocusError(400, 'Data limite inválida. Use o formato YYYY-MM-DD.');
  }

  return createUrgentTaskForUser(userId, {
    title: input.title.trim(),
    priority: input.priority ?? 'high',
    status: input.status ?? 'todo',
    tag: input.tag ? input.tag.trim() || null : null,
    due_date: input.due_date ?? null,
  });
}

export async function updateUrgentTask(
  taskId: string,
  userId: string,
  input: UpdateUrgentTaskRequest
): Promise<UrgentTask> {
  if (input.due_date && !isValidCalendarDate(input.due_date)) {
    throw new FocusError(400, 'Data limite inválida. Use o formato YYYY-MM-DD.');
  }

  const normalized: UpdateUrgentTaskRequest = {};
  if (input.title !== undefined) normalized.title = input.title.trim();
  if (input.priority !== undefined) normalized.priority = input.priority;
  if (input.status !== undefined) normalized.status = input.status;
  if (input.tag !== undefined) {
    normalized.tag = input.tag ? input.tag.trim() || null : null;
  }
  if (input.due_date !== undefined) normalized.due_date = input.due_date;
  if (input.completed !== undefined) normalized.completed = input.completed;

  const updated = await updateUrgentTaskForUser(taskId, userId, normalized);
  if (!updated) {
    throw new FocusError(404, 'Tarefa urgente não encontrada.');
  }
  return updated;
}

export async function deleteUrgentTask(taskId: string, userId: string): Promise<void> {
  const deleted = await deleteUrgentTaskForUser(taskId, userId);
  if (!deleted) {
    throw new FocusError(404, 'Tarefa urgente não encontrada.');
  }
}

export async function listDailyCheckins(
  userId: string,
  filter: { from?: string; to?: string } = {}
): Promise<DailyCheckin[]> {
  if (filter.from !== undefined && !isValidCalendarDate(filter.from)) {
    throw new FocusError(400, 'Parâmetro "from" inválido. Use o formato YYYY-MM-DD.');
  }
  if (filter.to !== undefined && !isValidCalendarDate(filter.to)) {
    throw new FocusError(400, 'Parâmetro "to" inválido. Use o formato YYYY-MM-DD.');
  }
  return findDailyCheckinsByUser(userId, filter);
}

export async function getDailyCheckin(
  userId: string,
  date: string
): Promise<DailyCheckin | null> {
  if (!isValidCalendarDate(date)) {
    throw new FocusError(400, 'Data do check-in inválida. Use o formato YYYY-MM-DD.');
  }
  return findDailyCheckinByDate(userId, date);
}

export async function upsertDailyCheckin(
  userId: string,
  date: string,
  input: UpsertDailyCheckinRequest
): Promise<DailyCheckin> {
  if (!isValidCalendarDate(date)) {
    throw new FocusError(400, 'Data do check-in inválida. Use o formato YYYY-MM-DD.');
  }

  return upsertDailyCheckinForUser(userId, date, {
    mood: input.mood,
    energy: input.energy,
    focus_note: input.focus_note ? input.focus_note.trim() || null : null,
  });
}
