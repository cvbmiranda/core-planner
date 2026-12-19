export type HabitColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

export interface Habit {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  /** Bitmask 1..127: Dom=1, Seg=2, Ter=4, Qua=8, Qui=16, Sex=32, Sab=64 */
  days_mask: number;
  color: HabitColor;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  user_id: string;
  /** Calendar date in YYYY-MM-DD format */
  log_date: string;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateHabitRequest {
  title: string;
  description?: string | null;
  days_mask?: number;
  color?: HabitColor;
}

export interface UpdateHabitRequest {
  title?: string;
  description?: string | null;
  days_mask?: number;
  color?: HabitColor;
  active?: boolean;
}

export interface UpsertHabitLogRequest {
  completed?: boolean;
}
