import type {
  BodyMetricLog,
  BodyProfile,
  CreateBodyMetricLogRequest,
  CreateMedicationItemRequest,
  CreateWorkoutLogRequest,
  DailyHealthLog,
  EndFastingSessionRequest,
  FastingSession,
  MedicationItem,
  MedicationLog,
  StartFastingSessionRequest,
  UpdateMedicationItemRequest,
  UpsertBodyProfileRequest,
  UpsertSleepLogRequest,
  UpsertWaterLogRequest,
  UpsertWorkoutScheduleRequest,
  WorkoutLog,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import {
  createHabitForUser,
  findHabitByIdForUser,
  updateHabitForUser,
} from '../habits/habits.repository.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createBodyMetricLogForUser,
  createFastingSessionForUser,
  createMedicationItemForUser,
  createWorkoutForUser,
  deleteBodyMetricLogForUser,
  deleteFastingSessionForUser,
  deleteMedicationItemForUser,
  deleteWorkoutForUser,
  endFastingSessionForUser,
  findBodyMetricLogsByUser,
  findBodyProfileByUser,
  findFastingSessionByIdForUser,
  findFastingSessionsByUser,
  findMedicationItemsByUser,
  findMedicationLogsByUser,
  findRecentSleepLogsByUser,
  findWaterLogByDateForUser,
  findWorkoutScheduleByUser,
  findWorkoutsByUser,
  updateMedicationItemForUser,
  updateWorkoutForUser,
  upsertBodyProfileForUser,
  upsertMedicationLogForUser,
  upsertSleepLogForUser,
  upsertWaterLogForUser,
  upsertWorkoutScheduleForUser,
} from './wellness.repository.js';

export class WellnessError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'WellnessError';
  }
}

export async function listWorkouts(userId: string): Promise<WorkoutLog[]> {
  return findWorkoutsByUser(userId);
}

export async function createWorkout(
  userId: string,
  input: CreateWorkoutLogRequest
): Promise<WorkoutLog> {
  if (!isValidCalendarDate(input.performed_date)) {
    throw new WellnessError(400, 'Data do treino inválida. Use o formato YYYY-MM-DD.');
  }

  return createWorkoutForUser(userId, {
    performed_date: input.performed_date,
    exercise: input.exercise.trim(),
    sets: input.sets,
    reps: input.reps,
    load_kg: input.load_kg ?? null,
    notes: input.notes ? input.notes.trim() || null : null,
    image_url: input.image_url ?? null,
  });
}

export async function deleteWorkout(workoutId: string, userId: string): Promise<void> {
  const deleted = await deleteWorkoutForUser(workoutId, userId);
  if (!deleted) {
    throw new WellnessError(404, 'Registro de treino não encontrado.');
  }
}

export async function updateWorkout(
  workoutId: string,
  userId: string,
  input: {
    exercise?: string;
    sets?: number;
    reps?: number;
    load_kg?: number | null;
    notes?: string | null;
    image_url?: string | null;
  }
): Promise<WorkoutLog> {
  const updated = await updateWorkoutForUser(workoutId, userId, input);
  if (!updated) {
    throw new WellnessError(404, 'Registro de treino não encontrado.');
  }
  return updated;
}

export async function listFastingSessions(userId: string): Promise<FastingSession[]> {
  return findFastingSessionsByUser(userId);
}

export async function startFastingSession(
  userId: string,
  input: StartFastingSessionRequest
): Promise<FastingSession> {
  if (input.started_at !== undefined && Number.isNaN(Date.parse(input.started_at))) {
    throw new WellnessError(400, 'Horário de início do jejum inválido.');
  }

  try {
    return await createFastingSessionForUser(userId, input);
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw new WellnessError(
        409,
        'Já existe um jejum ativo. Encerre o jejum atual antes de iniciar outro.'
      );
    }
    throw error;
  }
}

export async function endFastingSession(
  sessionId: string,
  userId: string,
  input: EndFastingSessionRequest
): Promise<FastingSession> {
  const existing = await findFastingSessionByIdForUser(sessionId, userId);
  if (!existing) {
    throw new WellnessError(404, 'Sessão de jejum não encontrada.');
  }
  if (existing.ended_at !== null) {
    throw new WellnessError(409, 'Esta sessão de jejum já foi encerrada.');
  }

  const endedAt = input.ended_at ? new Date(input.ended_at) : new Date();
  if (Number.isNaN(endedAt.getTime())) {
    throw new WellnessError(400, 'Horário de término do jejum inválido.');
  }

  const startedAtMs = Date.parse(existing.started_at);
  if (endedAt.getTime() < startedAtMs) {
    throw new WellnessError(
      400,
      'O horário de término não pode ser anterior ao início do jejum.'
    );
  }

  const updated = await endFastingSessionForUser(sessionId, userId, endedAt);
  if (!updated) {
    throw new WellnessError(404, 'Sessão de jejum não encontrada.');
  }
  return updated;
}

export async function deleteFastingSession(
  sessionId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteFastingSessionForUser(sessionId, userId);
  if (!deleted) {
    throw new WellnessError(404, 'Sessão de jejum não encontrada.');
  }
}

export async function getWaterLog(
  userId: string,
  date: string
): Promise<DailyHealthLog | null> {
  if (!isValidCalendarDate(date)) {
    throw new WellnessError(400, 'Data de hidratação inválida. Use YYYY-MM-DD.');
  }
  return findWaterLogByDateForUser(userId, date);
}

export async function upsertWaterLog(
  userId: string,
  date: string,
  input: UpsertWaterLogRequest
): Promise<DailyHealthLog> {
  if (!isValidCalendarDate(date)) {
    throw new WellnessError(400, 'Data de hidratação inválida. Use YYYY-MM-DD.');
  }
  return upsertWaterLogForUser(userId, date, input);
}

export async function listSleepLogs(
  userId: string,
  days = 14
): Promise<DailyHealthLog[]> {
  const clamped = Math.min(90, Math.max(1, Math.trunc(days)));
  return findRecentSleepLogsByUser(userId, clamped);
}

export async function upsertSleepLog(
  userId: string,
  date: string,
  input: UpsertSleepLogRequest
): Promise<DailyHealthLog> {
  if (!isValidCalendarDate(date)) {
    throw new WellnessError(400, 'Data de sono inválida. Use YYYY-MM-DD.');
  }
  return upsertSleepLogForUser(userId, date, input);
}

export async function listMedicationsWithLogs(
  userId: string,
  date?: string
): Promise<{ medications: MedicationItem[]; logs: MedicationLog[] }> {
  if (date !== undefined && !isValidCalendarDate(date)) {
    throw new WellnessError(400, 'Data inválida. Use o formato YYYY-MM-DD.');
  }
  const [medications, logs] = await Promise.all([
    findMedicationItemsByUser(userId),
    findMedicationLogsByUser(userId, date),
  ]);
  return { medications, logs };
}

export async function createMedication(
  userId: string,
  input: CreateMedicationItemRequest
): Promise<MedicationItem> {
  return createMedicationItemForUser(userId, {
    name: input.name.trim(),
    dosage: input.dosage ? input.dosage.trim() || null : null,
    schedule_time: input.schedule_time ? input.schedule_time.trim() || null : null,
  });
}

export async function updateMedication(
  medicationId: string,
  userId: string,
  input: UpdateMedicationItemRequest
): Promise<MedicationItem> {
  const normalized: UpdateMedicationItemRequest = {};
  if (input.name !== undefined) normalized.name = input.name.trim();
  if (input.dosage !== undefined) {
    normalized.dosage = input.dosage ? input.dosage.trim() || null : null;
  }
  if (input.schedule_time !== undefined) {
    normalized.schedule_time = input.schedule_time
      ? input.schedule_time.trim() || null
      : null;
  }
  if (input.active !== undefined) normalized.active = input.active;

  const updated = await updateMedicationItemForUser(medicationId, userId, normalized);
  if (!updated) {
    throw new WellnessError(404, 'Medicamento não encontrado.');
  }
  return updated;
}

export async function deleteMedication(
  medicationId: string,
  userId: string
): Promise<void> {
  const deleted = await deleteMedicationItemForUser(medicationId, userId);
  if (!deleted) {
    throw new WellnessError(404, 'Medicamento não encontrado.');
  }
}

export async function upsertMedicationLog(
  medicationId: string,
  userId: string,
  date: string,
  taken: boolean
): Promise<MedicationLog> {
  if (!isValidCalendarDate(date)) {
    throw new WellnessError(400, 'Data do registro inválida. Use YYYY-MM-DD.');
  }
  const log = await upsertMedicationLogForUser(medicationId, userId, date, taken);
  if (!log) {
    throw new WellnessError(404, 'Medicamento não encontrado.');
  }
  return log;
}

export async function getWorkoutSchedule(userId: string): Promise<WorkoutSchedule> {
  const existing = await findWorkoutScheduleByUser(userId);
  if (existing) {
    return existing;
  }
  return {
    user_id: userId,
    enabled: false,
    days_mask: 0,
    scheduled_time: '07:00',
    day_splits: {},
    linked_habit_id: null,
    sync_habit: false,
    updated_at: new Date(0).toISOString(),
  };
}

export async function upsertWorkoutSchedule(
  userId: string,
  input: UpsertWorkoutScheduleRequest
): Promise<WorkoutSchedule> {
  const daysMask = Math.trunc(input.days_mask);
  const enabled = input.enabled ?? daysMask > 0;
  const scheduledTime = input.scheduled_time.trim();
  const cleanSplits: Record<string, string> = {};
  if (input.day_splits) {
    for (const [key, value] of Object.entries(input.day_splits)) {
      if (!/^[0-6]$/.test(key)) continue;
      const trimmed = value.trim();
      if (trimmed) {
        cleanSplits[key] = trimmed.slice(0, 100);
      }
    }
  }

  const syncHabit = Boolean(input.sync_habit) && daysMask > 0;
  let linkedHabitId: string | null = null;

  if (syncHabit) {
    const requestedHabitId = input.linked_habit_id ?? null;
    if (requestedHabitId) {
      const owned = await findHabitByIdForUser(requestedHabitId, userId);
      if (!owned) {
        throw new WellnessError(404, 'Hábito vinculado não encontrado.');
      }
      await updateHabitForUser(owned.id, userId, {
        days_mask: daysMask,
        active: true,
      });
      linkedHabitId = owned.id;
    } else {
      const current = await findWorkoutScheduleByUser(userId);
      const existingHabit = current?.linked_habit_id
        ? await findHabitByIdForUser(current.linked_habit_id, userId)
        : null;
      if (existingHabit) {
        await updateHabitForUser(existingHabit.id, userId, {
          days_mask: daysMask,
          description: `Treino agendado às ${scheduledTime}`,
          active: true,
        });
        linkedHabitId = existingHabit.id;
      } else {
        const habitTitle = input.habit_title?.trim() || 'Ir para a academia';
        const created = await createHabitForUser(userId, {
          title: habitTitle.slice(0, 80),
          description: `Treino agendado às ${scheduledTime}`,
          days_mask: daysMask,
          color: 'amber',
        });
        linkedHabitId = created.id;
      }
    }
  }

  return upsertWorkoutScheduleForUser(userId, {
    enabled,
    days_mask: daysMask,
    scheduled_time: scheduledTime,
    day_splits: cleanSplits,
    linked_habit_id: linkedHabitId,
    sync_habit: syncHabit,
  });
}

export async function getBodyOverview(
  userId: string
): Promise<{ profile: BodyProfile; logs: BodyMetricLog[] }> {
  const [existing, logs] = await Promise.all([
    findBodyProfileByUser(userId),
    findBodyMetricLogsByUser(userId),
  ]);
  const profile: BodyProfile = existing ?? {
    user_id: userId,
    height_cm: null,
    target_weight_kg: null,
    goal_type: 'maintain',
    body_frame: 'neutral',
    updated_at: new Date(0).toISOString(),
  };
  return { profile, logs };
}

export async function upsertBodyProfile(
  userId: string,
  input: UpsertBodyProfileRequest
): Promise<BodyProfile> {
  return upsertBodyProfileForUser(userId, input);
}

export async function createBodyMetricLog(
  userId: string,
  input: CreateBodyMetricLogRequest
): Promise<BodyMetricLog> {
  if (!isValidCalendarDate(input.recorded_date)) {
    throw new WellnessError(400, 'Data do registro inválida. Use YYYY-MM-DD.');
  }
  return createBodyMetricLogForUser(userId, {
    ...input,
    notes: input.notes ? input.notes.trim() || null : null,
  });
}

export async function deleteBodyMetricLog(logId: string, userId: string): Promise<void> {
  const deleted = await deleteBodyMetricLogForUser(logId, userId);
  if (!deleted) {
    throw new WellnessError(404, 'Registro corporal não encontrado.');
  }
}
