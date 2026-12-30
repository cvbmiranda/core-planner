import type {
  BodyFrameType,
  BodyGoalType,
  BodyMetricLog,
  BodyProfile,
  CreateBodyMetricLogRequest,
  CreateMedicationItemRequest,
  CreateWorkoutLogRequest,
  DailyHealthLog,
  FastingSession,
  MedicationItem,
  MedicationLog,
  StartFastingSessionRequest,
  UpdateMedicationItemRequest,
  UpsertBodyProfileRequest,
  UpsertSleepLogRequest,
  UpsertWaterLogRequest,
  WorkoutLog,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface WorkoutRow {
  id: string;
  user_id: string;
  performed_date: string;
  exercise: string;
  sets: number;
  reps: number;
  load_kg: string | number | null;
  notes: string | null;
  image_url: string | null;
  created_at: Date;
}

interface FastingRow {
  id: string;
  user_id: string;
  target_hours: number;
  started_at: Date;
  ended_at: Date | null;
  created_at: Date;
}

interface DailyHealthRow {
  id: string;
  user_id: string;
  log_date: string;
  water_ml: number;
  water_goal_ml: number;
  sleep_minutes: number;
  sleep_goal_minutes: number;
  updated_at: Date;
}

interface MedicationItemRow {
  id: string;
  user_id: string;
  name: string;
  dosage: string | null;
  schedule_time: string | null;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

interface MedicationLogRow {
  id: string;
  user_id: string;
  medication_id: string;
  log_date: string;
  taken: boolean;
  updated_at: Date;
}

function toWorkout(row: WorkoutRow): WorkoutLog {
  return {
    id: row.id,
    user_id: row.user_id,
    performed_date: row.performed_date,
    exercise: row.exercise,
    sets: Number(row.sets),
    reps: Number(row.reps),
    load_kg: row.load_kg === null ? null : Number(row.load_kg),
    notes: row.notes,
    image_url: row.image_url ?? null,
    created_at: row.created_at.toISOString(),
  };
}

function toFasting(row: FastingRow): FastingSession {
  return {
    id: row.id,
    user_id: row.user_id,
    target_hours: Number(row.target_hours),
    started_at: row.started_at.toISOString(),
    ended_at: row.ended_at ? row.ended_at.toISOString() : null,
    created_at: row.created_at.toISOString(),
  };
}

function toDailyHealth(row: DailyHealthRow): DailyHealthLog {
  return {
    id: row.id,
    user_id: row.user_id,
    log_date: row.log_date,
    water_ml: Number(row.water_ml),
    water_goal_ml: Number(row.water_goal_ml),
    sleep_minutes: Number(row.sleep_minutes ?? 0),
    sleep_goal_minutes: Number(row.sleep_goal_minutes ?? 480),
    updated_at: row.updated_at.toISOString(),
  };
}

function toMedicationItem(row: MedicationItemRow): MedicationItem {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    dosage: row.dosage,
    schedule_time: row.schedule_time,
    active: row.active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toMedicationLog(row: MedicationLogRow): MedicationLog {
  return {
    id: row.id,
    user_id: row.user_id,
    medication_id: row.medication_id,
    log_date: row.log_date,
    taken: row.taken,
    updated_at: row.updated_at.toISOString(),
  };
}

// Workouts
export async function findWorkoutsByUser(userId: string): Promise<WorkoutLog[]> {
  const result = await pool.query<WorkoutRow>(
    `SELECT id, user_id,
            TO_CHAR(performed_date, 'YYYY-MM-DD') AS performed_date,
            exercise, sets, reps, load_kg, notes, image_url, created_at
     FROM workout_logs
     WHERE user_id = $1
     ORDER BY performed_date DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toWorkout);
}

export async function createWorkoutForUser(
  userId: string,
  input: CreateWorkoutLogRequest
): Promise<WorkoutLog> {
  const result = await pool.query<WorkoutRow>(
    `INSERT INTO workout_logs (user_id, performed_date, exercise, sets, reps, load_kg, notes, image_url)
     VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8)
     RETURNING id, user_id,
               TO_CHAR(performed_date, 'YYYY-MM-DD') AS performed_date,
               exercise, sets, reps, load_kg, notes, image_url, created_at`,
    [
      userId,
      input.performed_date,
      input.exercise,
      input.sets,
      input.reps,
      input.load_kg ?? null,
      input.notes ?? null,
      input.image_url ?? null,
    ]
  );
  return toWorkout(result.rows[0]);
}

export async function deleteWorkoutForUser(
  workoutId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM workout_logs
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [workoutId, userId]
  );
  return result.rowCount === 1;
}

export async function updateWorkoutForUser(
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
): Promise<WorkoutLog | null> {
  const existingRes = await pool.query<WorkoutRow>(
    `SELECT id, user_id,
            TO_CHAR(performed_date, 'YYYY-MM-DD') AS performed_date,
            exercise, sets, reps, load_kg, notes, image_url, created_at
     FROM workout_logs
     WHERE id = $1 AND user_id = $2`,
    [workoutId, userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) return null;

  const result = await pool.query<WorkoutRow>(
    `UPDATE workout_logs
     SET exercise = $1,
         sets = $2,
         reps = $3,
         load_kg = $4,
         notes = $5,
         image_url = $6
     WHERE id = $7 AND user_id = $8
     RETURNING id, user_id,
               TO_CHAR(performed_date, 'YYYY-MM-DD') AS performed_date,
               exercise, sets, reps, load_kg, notes, image_url, created_at`,
    [
      input.exercise !== undefined ? input.exercise.trim() : existing.exercise,
      input.sets !== undefined ? input.sets : existing.sets,
      input.reps !== undefined ? input.reps : existing.reps,
      input.load_kg !== undefined ? input.load_kg : existing.load_kg,
      input.notes !== undefined
        ? input.notes
          ? input.notes.trim() || null
          : null
        : existing.notes,
      input.image_url !== undefined ? input.image_url : existing.image_url,
      workoutId,
      userId,
    ]
  );
  return result.rows[0] ? toWorkout(result.rows[0]) : null;
}

// Fasting
export async function findFastingSessionsByUser(
  userId: string
): Promise<FastingSession[]> {
  const result = await pool.query<FastingRow>(
    `SELECT id, user_id, target_hours, started_at, ended_at, created_at
     FROM fasting_sessions
     WHERE user_id = $1
     ORDER BY started_at DESC`,
    [userId]
  );
  return result.rows.map(toFasting);
}

export async function findFastingSessionByIdForUser(
  sessionId: string,
  userId: string
): Promise<FastingSession | null> {
  const result = await pool.query<FastingRow>(
    `SELECT id, user_id, target_hours, started_at, ended_at, created_at
     FROM fasting_sessions
     WHERE id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  return result.rows[0] ? toFasting(result.rows[0]) : null;
}

export async function createFastingSessionForUser(
  userId: string,
  input: StartFastingSessionRequest
): Promise<FastingSession> {
  const startedAt = input.started_at ? new Date(input.started_at) : new Date();
  const result = await pool.query<FastingRow>(
    `INSERT INTO fasting_sessions (user_id, target_hours, started_at)
     VALUES ($1, $2, $3)
     RETURNING id, user_id, target_hours, started_at, ended_at, created_at`,
    [userId, input.target_hours, startedAt]
  );
  return toFasting(result.rows[0]);
}

export async function endFastingSessionForUser(
  sessionId: string,
  userId: string,
  endedAt: Date
): Promise<FastingSession | null> {
  const result = await pool.query<FastingRow>(
    `UPDATE fasting_sessions
     SET ended_at = $1
     WHERE id = $2 AND user_id = $3
     RETURNING id, user_id, target_hours, started_at, ended_at, created_at`,
    [endedAt, sessionId, userId]
  );
  return result.rows[0] ? toFasting(result.rows[0]) : null;
}

export async function deleteFastingSessionForUser(
  sessionId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM fasting_sessions
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [sessionId, userId]
  );
  return result.rowCount === 1;
}

// Hydration / Sleep / Daily health
export async function findDailyHealthLogsByUser(
  userId: string
): Promise<DailyHealthLog[]> {
  const result = await pool.query<DailyHealthRow>(
    `SELECT id, user_id,
            TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
            water_ml, water_goal_ml, sleep_minutes, sleep_goal_minutes, updated_at
     FROM daily_health_logs
     WHERE user_id = $1
     ORDER BY log_date DESC`,
    [userId]
  );
  return result.rows.map(toDailyHealth);
}

export async function findRecentSleepLogsByUser(
  userId: string,
  limit: number
): Promise<DailyHealthLog[]> {
  const result = await pool.query<DailyHealthRow>(
    `SELECT id, user_id,
            TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
            water_ml, water_goal_ml, sleep_minutes, sleep_goal_minutes, updated_at
     FROM daily_health_logs
     WHERE user_id = $1
     ORDER BY log_date DESC
     LIMIT $2`,
    [userId, limit]
  );
  return result.rows.map(toDailyHealth);
}

export async function findWaterLogByDateForUser(
  userId: string,
  date: string
): Promise<DailyHealthLog | null> {
  const result = await pool.query<DailyHealthRow>(
    `SELECT id, user_id,
            TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
            water_ml, water_goal_ml, sleep_minutes, sleep_goal_minutes, updated_at
     FROM daily_health_logs
     WHERE user_id = $1 AND log_date = $2::date`,
    [userId, date]
  );
  return result.rows[0] ? toDailyHealth(result.rows[0]) : null;
}

export async function upsertWaterLogForUser(
  userId: string,
  date: string,
  input: UpsertWaterLogRequest
): Promise<DailyHealthLog> {
  const result = await pool.query<DailyHealthRow>(
    `INSERT INTO daily_health_logs (user_id, log_date, water_ml, water_goal_ml)
     VALUES ($1, $2::date, $3, COALESCE($4, 2000))
     ON CONFLICT (user_id, log_date)
     DO UPDATE SET water_ml = EXCLUDED.water_ml,
                   water_goal_ml = COALESCE($4, daily_health_logs.water_goal_ml),
                   updated_at = NOW()
     RETURNING id, user_id,
               TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
               water_ml, water_goal_ml, sleep_minutes, sleep_goal_minutes, updated_at`,
    [userId, date, input.water_ml, input.water_goal_ml ?? null]
  );
  return toDailyHealth(result.rows[0]);
}

export async function upsertSleepLogForUser(
  userId: string,
  date: string,
  input: UpsertSleepLogRequest
): Promise<DailyHealthLog> {
  const result = await pool.query<DailyHealthRow>(
    `INSERT INTO daily_health_logs (user_id, log_date, sleep_minutes, sleep_goal_minutes)
     VALUES ($1, $2::date, $3, COALESCE($4, 480))
     ON CONFLICT (user_id, log_date)
     DO UPDATE SET sleep_minutes = EXCLUDED.sleep_minutes,
                   sleep_goal_minutes = COALESCE($4, daily_health_logs.sleep_goal_minutes),
                   updated_at = NOW()
     RETURNING id, user_id,
               TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
               water_ml, water_goal_ml, sleep_minutes, sleep_goal_minutes, updated_at`,
    [userId, date, input.sleep_minutes, input.sleep_goal_minutes ?? null]
  );
  return toDailyHealth(result.rows[0]);
}

// Medications
export async function findMedicationItemsByUser(
  userId: string
): Promise<MedicationItem[]> {
  const result = await pool.query<MedicationItemRow>(
    `SELECT id, user_id, name, dosage, schedule_time, active, created_at, updated_at
     FROM medication_items
     WHERE user_id = $1
     ORDER BY active DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toMedicationItem);
}

export async function createMedicationItemForUser(
  userId: string,
  input: CreateMedicationItemRequest
): Promise<MedicationItem> {
  const result = await pool.query<MedicationItemRow>(
    `INSERT INTO medication_items (user_id, name, dosage, schedule_time)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, name, dosage, schedule_time, active, created_at, updated_at`,
    [userId, input.name, input.dosage ?? null, input.schedule_time ?? null]
  );
  return toMedicationItem(result.rows[0]);
}

export async function updateMedicationItemForUser(
  medicationId: string,
  userId: string,
  input: UpdateMedicationItemRequest
): Promise<MedicationItem | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (input.dosage !== undefined) {
    values.push(input.dosage);
    sets.push(`dosage = $${values.length}`);
  }
  if (input.schedule_time !== undefined) {
    values.push(input.schedule_time);
    sets.push(`schedule_time = $${values.length}`);
  }
  if (input.active !== undefined) {
    values.push(input.active);
    sets.push(`active = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<MedicationItemRow>(
      `SELECT id, user_id, name, dosage, schedule_time, active, created_at, updated_at
       FROM medication_items
       WHERE id = $1 AND user_id = $2`,
      [medicationId, userId]
    );
    return existing.rows[0] ? toMedicationItem(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(medicationId, userId);

  const result = await pool.query<MedicationItemRow>(
    `UPDATE medication_items
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, name, dosage, schedule_time, active, created_at, updated_at`,
    values
  );
  return result.rows[0] ? toMedicationItem(result.rows[0]) : null;
}

export async function deleteMedicationItemForUser(
  medicationId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM medication_items
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [medicationId, userId]
  );
  return result.rowCount === 1;
}

export async function findMedicationLogsByUser(
  userId: string,
  date?: string
): Promise<MedicationLog[]> {
  if (date) {
    const result = await pool.query<MedicationLogRow>(
      `SELECT id, user_id, medication_id,
              TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
              taken, updated_at
       FROM medication_logs
       WHERE user_id = $1 AND log_date = $2::date`,
      [userId, date]
    );
    return result.rows.map(toMedicationLog);
  }

  const result = await pool.query<MedicationLogRow>(
    `SELECT id, user_id, medication_id,
            TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
            taken, updated_at
     FROM medication_logs
     WHERE user_id = $1
     ORDER BY log_date DESC`,
    [userId]
  );
  return result.rows.map(toMedicationLog);
}

export async function upsertMedicationLogForUser(
  medicationId: string,
  userId: string,
  date: string,
  taken: boolean
): Promise<MedicationLog | null> {
  // Confirm ownership of medication_item first
  const owned = await pool.query<{ id: string }>(
    `SELECT id FROM medication_items WHERE id = $1 AND user_id = $2`,
    [medicationId, userId]
  );
  if (!owned.rows[0]) {
    return null;
  }

  const result = await pool.query<MedicationLogRow>(
    `INSERT INTO medication_logs (user_id, medication_id, log_date, taken)
     VALUES ($1, $2, $3::date, $4)
     ON CONFLICT (medication_id, log_date)
     DO UPDATE SET taken = EXCLUDED.taken,
                   updated_at = NOW()
     RETURNING id, user_id, medication_id,
               TO_CHAR(log_date, 'YYYY-MM-DD') AS log_date,
               taken, updated_at`,
    [userId, medicationId, date, taken]
  );
  return toMedicationLog(result.rows[0]);
}

interface WorkoutScheduleRow {
  user_id: string;
  enabled: boolean;
  days_mask: number;
  scheduled_time: string;
  day_splits: Record<string, string> | null;
  linked_habit_id: string | null;
  sync_habit: boolean;
  updated_at: Date;
}

function toWorkoutSchedule(row: WorkoutScheduleRow): WorkoutSchedule {
  return {
    user_id: row.user_id,
    enabled: row.enabled,
    days_mask: Number(row.days_mask),
    scheduled_time: row.scheduled_time,
    day_splits:
      row.day_splits && typeof row.day_splits === 'object' ? row.day_splits : {},
    linked_habit_id: row.linked_habit_id,
    sync_habit: row.sync_habit,
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findWorkoutScheduleByUser(
  userId: string
): Promise<WorkoutSchedule | null> {
  const result = await pool.query<WorkoutScheduleRow>(
    `SELECT user_id, enabled, days_mask, scheduled_time, day_splits, linked_habit_id, sync_habit, updated_at
     FROM workout_schedules
     WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] ? toWorkoutSchedule(result.rows[0]) : null;
}

export async function upsertWorkoutScheduleForUser(
  userId: string,
  input: {
    enabled: boolean;
    days_mask: number;
    scheduled_time: string;
    day_splits: Record<string, string>;
    linked_habit_id: string | null;
    sync_habit: boolean;
  }
): Promise<WorkoutSchedule> {
  const result = await pool.query<WorkoutScheduleRow>(
    `INSERT INTO workout_schedules (
       user_id, enabled, days_mask, scheduled_time, day_splits, linked_habit_id, sync_habit
     )
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)
     ON CONFLICT (user_id)
     DO UPDATE SET enabled = EXCLUDED.enabled,
                   days_mask = EXCLUDED.days_mask,
                   scheduled_time = EXCLUDED.scheduled_time,
                   day_splits = EXCLUDED.day_splits,
                   linked_habit_id = EXCLUDED.linked_habit_id,
                   sync_habit = EXCLUDED.sync_habit,
                   updated_at = NOW()
     RETURNING user_id, enabled, days_mask, scheduled_time, day_splits, linked_habit_id, sync_habit, updated_at`,
    [
      userId,
      input.enabled,
      input.days_mask,
      input.scheduled_time,
      JSON.stringify(input.day_splits),
      input.linked_habit_id,
      input.sync_habit,
    ]
  );
  return toWorkoutSchedule(result.rows[0]);
}

// Body profile & metrics
interface BodyProfileRow {
  user_id: string;
  height_cm: number | null;
  target_weight_kg: string | number | null;
  goal_type: BodyGoalType;
  body_frame: BodyFrameType;
  updated_at: Date;
}

interface BodyMetricLogRow {
  id: string;
  user_id: string;
  recorded_date: string;
  weight_kg: string | number;
  body_fat_pct: string | number | null;
  waist_cm: string | number | null;
  chest_cm: string | number | null;
  arm_cm: string | number | null;
  photo_url: string | null;
  notes: string | null;
  created_at: Date;
}

function toBodyProfile(row: BodyProfileRow): BodyProfile {
  return {
    user_id: row.user_id,
    height_cm: row.height_cm !== null ? Number(row.height_cm) : null,
    target_weight_kg: row.target_weight_kg !== null ? Number(row.target_weight_kg) : null,
    goal_type: row.goal_type,
    body_frame: row.body_frame,
    updated_at: row.updated_at.toISOString(),
  };
}

function toBodyMetricLog(row: BodyMetricLogRow): BodyMetricLog {
  return {
    id: row.id,
    user_id: row.user_id,
    recorded_date: row.recorded_date,
    weight_kg: Number(row.weight_kg),
    body_fat_pct: row.body_fat_pct !== null ? Number(row.body_fat_pct) : null,
    waist_cm: row.waist_cm !== null ? Number(row.waist_cm) : null,
    chest_cm: row.chest_cm !== null ? Number(row.chest_cm) : null,
    arm_cm: row.arm_cm !== null ? Number(row.arm_cm) : null,
    photo_url: row.photo_url,
    notes: row.notes,
    created_at: row.created_at.toISOString(),
  };
}

export async function findBodyProfileByUser(userId: string): Promise<BodyProfile | null> {
  const result = await pool.query<BodyProfileRow>(
    `SELECT user_id, height_cm, target_weight_kg, goal_type, body_frame, updated_at
     FROM body_profiles
     WHERE user_id = $1`,
    [userId]
  );
  return result.rows[0] ? toBodyProfile(result.rows[0]) : null;
}

export async function upsertBodyProfileForUser(
  userId: string,
  input: UpsertBodyProfileRequest
): Promise<BodyProfile> {
  const result = await pool.query<BodyProfileRow>(
    `INSERT INTO body_profiles (user_id, height_cm, target_weight_kg, goal_type, body_frame)
     VALUES ($1, $2, $3, COALESCE($4, 'maintain'), COALESCE($5, 'neutral'))
     ON CONFLICT (user_id)
     DO UPDATE SET
       height_cm = COALESCE($2, body_profiles.height_cm),
       target_weight_kg = COALESCE($3, body_profiles.target_weight_kg),
       goal_type = COALESCE($4, body_profiles.goal_type),
       body_frame = COALESCE($5, body_profiles.body_frame),
       updated_at = NOW()
     RETURNING user_id, height_cm, target_weight_kg, goal_type, body_frame, updated_at`,
    [
      userId,
      input.height_cm ?? null,
      input.target_weight_kg ?? null,
      input.goal_type ?? null,
      input.body_frame ?? null,
    ]
  );
  return toBodyProfile(result.rows[0]);
}

export async function findBodyMetricLogsByUser(userId: string): Promise<BodyMetricLog[]> {
  const result = await pool.query<BodyMetricLogRow>(
    `SELECT id, user_id,
            TO_CHAR(recorded_date, 'YYYY-MM-DD') AS recorded_date,
            weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, photo_url, notes, created_at
     FROM body_metric_logs
     WHERE user_id = $1
     ORDER BY recorded_date DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toBodyMetricLog);
}

export async function createBodyMetricLogForUser(
  userId: string,
  input: CreateBodyMetricLogRequest
): Promise<BodyMetricLog> {
  const result = await pool.query<BodyMetricLogRow>(
    `INSERT INTO body_metric_logs (
       user_id, recorded_date, weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, photo_url, notes
     )
     VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, user_id,
               TO_CHAR(recorded_date, 'YYYY-MM-DD') AS recorded_date,
               weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, photo_url, notes, created_at`,
    [
      userId,
      input.recorded_date,
      input.weight_kg,
      input.body_fat_pct ?? null,
      input.waist_cm ?? null,
      input.chest_cm ?? null,
      input.arm_cm ?? null,
      input.photo_url ?? null,
      input.notes ?? null,
    ]
  );
  return toBodyMetricLog(result.rows[0]);
}

export async function deleteBodyMetricLogForUser(
  logId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM body_metric_logs WHERE id = $1 AND user_id = $2 RETURNING id`,
    [logId, userId]
  );
  return result.rowCount === 1;
}
