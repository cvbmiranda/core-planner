export interface FocusSession {
  id: string;
  user_id: string;
  label: string;
  duration_minutes: number;
  /** Calendar date in YYYY-MM-DD format */
  session_date: string;
  completed_at: string;
}

export interface CreateFocusSessionRequest {
  label?: string;
  duration_minutes: number;
  session_date: string;
}

export type UrgentTaskPriority = 'high' | 'medium' | 'low';
export type UrgentTaskStatus = 'todo' | 'in_progress' | 'done';

export interface UrgentTask {
  id: string;
  user_id: string;
  title: string;
  priority: UrgentTaskPriority;
  status: UrgentTaskStatus;
  tag: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateUrgentTaskRequest {
  title: string;
  priority?: UrgentTaskPriority;
  status?: UrgentTaskStatus;
  tag?: string | null;
  due_date?: string | null;
}

export interface UpdateUrgentTaskRequest {
  title?: string;
  priority?: UrgentTaskPriority;
  status?: UrgentTaskStatus;
  tag?: string | null;
  due_date?: string | null;
  completed?: boolean;
}

export interface DailyCheckin {
  id: string;
  user_id: string;
  /** Calendar date in YYYY-MM-DD format */
  checkin_date: string;
  mood: number;
  energy: number;
  focus_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertDailyCheckinRequest {
  mood: number;
  energy: number;
  focus_note?: string | null;
}

export type StudyGoalStatus = 'active' | 'completed' | 'paused';

export interface StudyGoal {
  id: string;
  user_id: string;
  title: string;
  category: string | null;
  target_minutes: number;
  logged_minutes: number;
  weekly_goal_minutes: number;
  /** Calendar date in YYYY-MM-DD format */
  deadline: string | null;
  notes: string | null;
  status: StudyGoalStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateStudyGoalRequest {
  title: string;
  category?: string | null;
  target_minutes?: number;
  weekly_goal_minutes?: number;
  deadline?: string | null;
  notes?: string | null;
}

export interface UpdateStudyGoalRequest {
  title?: string;
  category?: string | null;
  target_minutes?: number;
  logged_minutes?: number;
  add_minutes?: number;
  weekly_goal_minutes?: number;
  deadline?: string | null;
  notes?: string | null;
  status?: StudyGoalStatus;
}
