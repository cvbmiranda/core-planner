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

export interface WorkoutSchedule {
  user_id: string;
  enabled: boolean;
  /** Bitmask 0..127: Dom=1, Seg=2, Ter=4, Qua=8, Qui=16, Sex=32, Sab=64 */
  days_mask: number;
  /** HH:MM */
  scheduled_time: string;
  /** Optional map of weekday index ("0".."6") to workout split label */
  day_splits: Record<string, string>;
  linked_habit_id: string | null;
  sync_habit: boolean;
  updated_at: string;
}

export interface UpsertWorkoutScheduleRequest {
  enabled?: boolean;
  days_mask: number;
  scheduled_time: string;
  day_splits?: Record<string, string>;
  sync_habit?: boolean;
  linked_habit_id?: string | null;
  habit_title?: string;
}

export type BodyGoalType = 'lose' | 'gain' | 'maintain';
export type BodyFrameType = 'masculine' | 'feminine' | 'neutral';

export interface BodyProfile {
  user_id: string;
  height_cm: number | null;
  target_weight_kg: number | null;
  goal_type: BodyGoalType;
  body_frame: BodyFrameType;
  updated_at: string;
}

export interface UpsertBodyProfileRequest {
  height_cm?: number | null;
  target_weight_kg?: number | null;
  goal_type?: BodyGoalType;
  body_frame?: BodyFrameType;
}

export interface BodyMetricLog {
  id: string;
  user_id: string;
  /** YYYY-MM-DD */
  recorded_date: string;
  weight_kg: number;
  body_fat_pct: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  photo_url: string | null;
  notes: string | null;
  created_at: string;
}

export interface CreateBodyMetricLogRequest {
  recorded_date: string;
  weight_kg: number;
  body_fat_pct?: number | null;
  waist_cm?: number | null;
  chest_cm?: number | null;
  arm_cm?: number | null;
  photo_url?: string | null;
  notes?: string | null;
}
