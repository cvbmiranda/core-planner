import type {
  CreateFocusSessionRequest,
  CreateStudyGoalRequest,
  CreateUrgentTaskRequest,
  DailyCheckin,
  FocusSession,
  StudyGoal,
  StudyGoalStatus,
  UpdateStudyGoalRequest,
  UpdateUrgentTaskRequest,
  UpsertDailyCheckinRequest,
  UrgentTask,
  UrgentTaskPriority,
  UrgentTaskStatus,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface FocusSessionRow {
  id: string;
  user_id: string;
  label: string;
  duration_minutes: number;
  session_date: string;
  completed_at: Date;
}

interface UrgentTaskRow {
  id: string;
  user_id: string;
  title: string;
  priority: UrgentTaskPriority;
  status: UrgentTaskStatus;
  tag: string | null;
  due_date: string | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface DailyCheckinRow {
  id: string;
  user_id: string;
  checkin_date: string;
  mood: number;
  energy: number;
  focus_note: string | null;
  created_at: Date;
  updated_at: Date;
}

function toFocusSession(row: FocusSessionRow): FocusSession {
  return {
    id: row.id,
    user_id: row.user_id,
    label: row.label,
    duration_minutes: Number(row.duration_minutes),
    session_date: row.session_date,
    completed_at: row.completed_at.toISOString(),
  };
}

function toUrgentTask(row: UrgentTaskRow): UrgentTask {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    priority: row.priority,
    status: row.status ?? (row.completed_at ? 'done' : 'todo'),
    tag: row.tag ?? null,
    due_date: row.due_date,
    completed_at: row.completed_at ? row.completed_at.toISOString() : null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toDailyCheckin(row: DailyCheckinRow): DailyCheckin {
  return {
    id: row.id,
    user_id: row.user_id,
    checkin_date: row.checkin_date,
    mood: Number(row.mood),
    energy: Number(row.energy),
    focus_note: row.focus_note,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findFocusSessionsByUser(
  userId: string,
  date?: string
): Promise<FocusSession[]> {
  if (date) {
    const result = await pool.query<FocusSessionRow>(
      `SELECT id, user_id, label, duration_minutes,
              TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
              completed_at
       FROM focus_sessions
       WHERE user_id = $1 AND session_date = $2::date
       ORDER BY completed_at DESC`,
      [userId, date]
    );
    return result.rows.map(toFocusSession);
  }

  const result = await pool.query<FocusSessionRow>(
    `SELECT id, user_id, label, duration_minutes,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
            completed_at
     FROM focus_sessions
     WHERE user_id = $1
     ORDER BY session_date DESC, completed_at DESC`,
    [userId]
  );
  return result.rows.map(toFocusSession);
}

export async function createFocusSessionForUser(
  userId: string,
  input: CreateFocusSessionRequest
): Promise<FocusSession> {
  const result = await pool.query<FocusSessionRow>(
    `INSERT INTO focus_sessions (user_id, label, duration_minutes, session_date)
     VALUES ($1, $2, $3, $4::date)
     RETURNING id, user_id, label, duration_minutes,
               TO_CHAR(session_date, 'YYYY-MM-DD') AS session_date,
               completed_at`,
    [userId, input.label || 'Sessão de foco', input.duration_minutes, input.session_date]
  );
  return toFocusSession(result.rows[0]);
}

export async function findUrgentTasksByUser(userId: string): Promise<UrgentTask[]> {
  const result = await pool.query<UrgentTaskRow>(
    `SELECT id, user_id, title, priority, status, tag,
            TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
            completed_at, created_at, updated_at
     FROM urgent_tasks
     WHERE user_id = $1
     ORDER BY completed_at NULLS FIRST,
              CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC,
              created_at DESC`,
    [userId]
  );
  return result.rows.map(toUrgentTask);
}

export async function createUrgentTaskForUser(
  userId: string,
  input: CreateUrgentTaskRequest
): Promise<UrgentTask> {
  const status: UrgentTaskStatus = input.status ?? 'todo';
  const completedAt = status === 'done' ? new Date() : null;
  const result = await pool.query<UrgentTaskRow>(
    `INSERT INTO urgent_tasks (user_id, title, priority, status, tag, due_date, completed_at)
     VALUES ($1, $2, $3, $4, $5, $6::date, $7)
     RETURNING id, user_id, title, priority, status, tag,
               TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
               completed_at, created_at, updated_at`,
    [
      userId,
      input.title,
      input.priority ?? 'high',
      status,
      input.tag ?? null,
      input.due_date ?? null,
      completedAt,
    ]
  );
  return toUrgentTask(result.rows[0]);
}

export async function updateUrgentTaskForUser(
  taskId: string,
  userId: string,
  input: UpdateUrgentTaskRequest
): Promise<UrgentTask | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.priority !== undefined) {
    values.push(input.priority);
    sets.push(`priority = $${values.length}`);
  }
  if (input.tag !== undefined) {
    values.push(input.tag);
    sets.push(`tag = $${values.length}`);
  }
  if (input.due_date !== undefined) {
    values.push(input.due_date);
    sets.push(`due_date = $${values.length}::date`);
  }

  if (input.status !== undefined) {
    values.push(input.status);
    sets.push(`status = $${values.length}`);
    sets.push(
      input.status === 'done'
        ? 'completed_at = COALESCE(completed_at, NOW())'
        : 'completed_at = NULL'
    );
  } else if (input.completed !== undefined) {
    sets.push(
      input.completed
        ? `status = 'done', completed_at = COALESCE(completed_at, NOW())`
        : `status = 'todo', completed_at = NULL`
    );
  }

  if (sets.length === 0) {
    const existing = await pool.query<UrgentTaskRow>(
      `SELECT id, user_id, title, priority, status, tag,
              TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
              completed_at, created_at, updated_at
       FROM urgent_tasks
       WHERE id = $1 AND user_id = $2`,
      [taskId, userId]
    );
    return existing.rows[0] ? toUrgentTask(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(taskId, userId);

  const result = await pool.query<UrgentTaskRow>(
    `UPDATE urgent_tasks
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, title, priority, status, tag,
               TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
               completed_at, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toUrgentTask(result.rows[0]) : null;
}

export async function deleteUrgentTaskForUser(
  taskId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM urgent_tasks
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [taskId, userId]
  );
  return result.rowCount === 1;
}

export async function findDailyCheckinsByUser(
  userId: string,
  filter: { from?: string; to?: string } = {}
): Promise<DailyCheckin[]> {
  const conditions = ['user_id = $1'];
  const values: unknown[] = [userId];

  if (filter.from) {
    values.push(filter.from);
    conditions.push(`checkin_date >= $${values.length}::date`);
  }
  if (filter.to) {
    values.push(filter.to);
    conditions.push(`checkin_date <= $${values.length}::date`);
  }

  const result = await pool.query<DailyCheckinRow>(
    `SELECT id, user_id,
            TO_CHAR(checkin_date, 'YYYY-MM-DD') AS checkin_date,
            mood, energy, focus_note, created_at, updated_at
     FROM daily_checkins
     WHERE ${conditions.join(' AND ')}
     ORDER BY checkin_date DESC`,
    values
  );
  return result.rows.map(toDailyCheckin);
}

export async function findDailyCheckinByDate(
  userId: string,
  date: string
): Promise<DailyCheckin | null> {
  const result = await pool.query<DailyCheckinRow>(
    `SELECT id, user_id,
            TO_CHAR(checkin_date, 'YYYY-MM-DD') AS checkin_date,
            mood, energy, focus_note, created_at, updated_at
     FROM daily_checkins
     WHERE user_id = $1 AND checkin_date = $2::date`,
    [userId, date]
  );
  return result.rows[0] ? toDailyCheckin(result.rows[0]) : null;
}

export async function upsertDailyCheckinForUser(
  userId: string,
  date: string,
  input: UpsertDailyCheckinRequest
): Promise<DailyCheckin> {
  const result = await pool.query<DailyCheckinRow>(
    `INSERT INTO daily_checkins (user_id, checkin_date, mood, energy, focus_note)
     VALUES ($1, $2::date, $3, $4, $5)
     ON CONFLICT (user_id, checkin_date)
     DO UPDATE SET mood = EXCLUDED.mood,
                   energy = EXCLUDED.energy,
                   focus_note = EXCLUDED.focus_note,
                   updated_at = NOW()
     RETURNING id, user_id,
               TO_CHAR(checkin_date, 'YYYY-MM-DD') AS checkin_date,
               mood, energy, focus_note, created_at, updated_at`,
    [userId, date, input.mood, input.energy, input.focus_note ?? null]
  );
  return toDailyCheckin(result.rows[0]);
}

interface StudyGoalRow {
  id: string;
  user_id: string;
  title: string;
  category: string | null;
  target_minutes: number;
  logged_minutes: number;
  weekly_goal_minutes: number;
  deadline: string | null;
  notes: string | null;
  status: StudyGoalStatus;
  created_at: Date;
  updated_at: Date;
}

function toStudyGoal(row: StudyGoalRow): StudyGoal {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    category: row.category,
    target_minutes: Number(row.target_minutes),
    logged_minutes: Number(row.logged_minutes),
    weekly_goal_minutes: Number(row.weekly_goal_minutes),
    deadline: row.deadline,
    notes: row.notes,
    status: row.status,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findStudyGoalsByUser(userId: string): Promise<StudyGoal[]> {
  const result = await pool.query<StudyGoalRow>(
    `SELECT id, user_id, title, category, target_minutes, logged_minutes,
            weekly_goal_minutes,
            TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
            notes, status, created_at, updated_at
     FROM study_goals
     WHERE user_id = $1
     ORDER BY
       CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
       deadline ASC NULLS LAST,
       updated_at DESC`,
    [userId]
  );
  return result.rows.map(toStudyGoal);
}

export async function createStudyGoalForUser(
  userId: string,
  input: CreateStudyGoalRequest
): Promise<StudyGoal> {
  const result = await pool.query<StudyGoalRow>(
    `INSERT INTO study_goals (
       user_id, title, category, target_minutes, weekly_goal_minutes, deadline, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6::date, $7)
     RETURNING id, user_id, title, category, target_minutes, logged_minutes,
               weekly_goal_minutes,
               TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
               notes, status, created_at, updated_at`,
    [
      userId,
      input.title,
      input.category ?? null,
      input.target_minutes ?? 600,
      input.weekly_goal_minutes ?? 180,
      input.deadline ?? null,
      input.notes ?? null,
    ]
  );
  return toStudyGoal(result.rows[0]);
}

export async function updateStudyGoalForUser(
  goalId: string,
  userId: string,
  input: UpdateStudyGoalRequest
): Promise<StudyGoal | null> {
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
  if (input.target_minutes !== undefined) {
    values.push(input.target_minutes);
    sets.push(`target_minutes = $${values.length}`);
  }
  if (input.logged_minutes !== undefined) {
    values.push(input.logged_minutes);
    sets.push(`logged_minutes = $${values.length}`);
  } else if (input.add_minutes !== undefined && input.add_minutes !== 0) {
    values.push(input.add_minutes);
    sets.push(`logged_minutes = GREATEST(0, logged_minutes + $${values.length})`);
  }
  if (input.weekly_goal_minutes !== undefined) {
    values.push(input.weekly_goal_minutes);
    sets.push(`weekly_goal_minutes = $${values.length}`);
  }
  if (input.deadline !== undefined) {
    values.push(input.deadline);
    sets.push(`deadline = $${values.length}::date`);
  }
  if (input.notes !== undefined) {
    values.push(input.notes);
    sets.push(`notes = $${values.length}`);
  }
  if (input.status !== undefined) {
    values.push(input.status);
    sets.push(`status = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<StudyGoalRow>(
      `SELECT id, user_id, title, category, target_minutes, logged_minutes,
              weekly_goal_minutes,
              TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
              notes, status, created_at, updated_at
       FROM study_goals
       WHERE id = $1 AND user_id = $2`,
      [goalId, userId]
    );
    return existing.rows[0] ? toStudyGoal(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(goalId, userId);

  const result = await pool.query<StudyGoalRow>(
    `UPDATE study_goals
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, title, category, target_minutes, logged_minutes,
               weekly_goal_minutes,
               TO_CHAR(deadline, 'YYYY-MM-DD') AS deadline,
               notes, status, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toStudyGoal(result.rows[0]) : null;
}

export async function deleteStudyGoalForUser(
  goalId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM study_goals
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [goalId, userId]
  );
  return result.rowCount === 1;
}
