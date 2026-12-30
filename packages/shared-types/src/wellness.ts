export interface WorkoutLog {
  id: string;
  user_id: string;
  /** Calendar date in YYYY-MM-DD format */
  performed_date: string;
  exercise: string;
  sets: number;
  reps: number;
  load_kg: number | null;
  notes: string | null;
  image_url: string | null;
  created_at: string;
}

export interface CreateWorkoutLogRequest {
  performed_date: string;
  exercise: string;
  sets: number;
  reps: number;
  load_kg?: number | null;
  notes?: string | null;
  image_url?: string | null;
}

export interface FastingSession {
  id: string;
  user_id: string;
  target_hours: number;
  started_at: string;
  ended_at: string | null;
  created_at: string;
}

export interface StartFastingSessionRequest {
  target_hours: number;
  started_at?: string;
}

export interface EndFastingSessionRequest {
  ended_at?: string;
}

export interface DailyHealthLog {
  id: string;
  user_id: string;
  /** Calendar date in YYYY-MM-DD format */
  log_date: string;
  water_ml: number;
  water_goal_ml: number;
  sleep_minutes: number;
  sleep_goal_minutes: number;
  updated_at: string;
}

export interface UpsertWaterLogRequest {
  water_ml: number;
  water_goal_ml?: number;
}

export interface UpsertSleepLogRequest {
  sleep_minutes: number;
  sleep_goal_minutes?: number;
}

export interface MedicationItem {
  id: string;
  user_id: string;
  name: string;
  dosage: string | null;
  schedule_time: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateMedicationItemRequest {
  name: string;
  dosage?: string | null;
  schedule_time?: string | null;
}

export interface UpdateMedicationItemRequest {
  name?: string;
  dosage?: string | null;
  schedule_time?: string | null;
  active?: boolean;
}

export interface MedicationLog {
  id: string;
  user_id: string;
  medication_id: string;
  /** Calendar date in YYYY-MM-DD format */
  log_date: string;
  taken: boolean;
  updated_at: string;
}

export interface UpsertMedicationLogRequest {
  taken: boolean;
}
