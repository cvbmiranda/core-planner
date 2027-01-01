import type {
  CreateDreamBoardItemRequest,
  CreateLifeGoalRequest,
  DreamBoardItem,
  LifeGoal,
  LifeGoalCategory,
  LifeGoalStatus,
  LifeGoalSubtask,
  UpdateLifeGoalRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

export class LifeGoalError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'LifeGoalError';
  }
}

interface LifeGoalRow {
  id: string;
  user_id: string;
  title: string;
  category: LifeGoalCategory;
  target_date: string | null;
  linked_habit_id: string | null;
  linked_habit_title: string | null;
  linked_habit_checkins: string | number;
  linked_book_id: string | null;
  linked_book_title: string | null;
  linked_book_current_page: number | null;
  linked_book_total_pages: number | null;
  target_count: number;
  status: LifeGoalStatus;
  created_at: Date;
  updated_at: Date;
}

interface SubtaskRow {
  id: string;
  goal_id: string;
  user_id: string;
  title: string;
  completed: boolean;
  created_at: Date;
}

interface DreamRow {
  id: string;
  user_id: string;
  title: string;
  category: string;
  note: string | null;
  image_url: string | null;
  target_year: number | null;
  created_at: Date;
}

function computeProgressPct(row: LifeGoalRow, subtasks: LifeGoalSubtask[]): number {
  if (row.status === 'completed') return 100;

  const signals: number[] = [];

  if (row.linked_habit_id && row.target_count > 0) {
    const checkins = Number(row.linked_habit_checkins) || 0;
    signals.push(Math.min(1, checkins / row.target_count));
  }

  if (
    row.linked_book_id &&
    row.linked_book_total_pages !== null &&
    row.linked_book_total_pages > 0
  ) {
    const cur = row.linked_book_current_page ?? 0;
    signals.push(Math.min(1, cur / row.linked_book_total_pages));
  }

  if (subtasks.length > 0) {
    const done = subtasks.filter((s) => s.completed).length;
    signals.push(done / subtasks.length);
  }

  if (signals.length === 0) return 0;
  const avg = signals.reduce((sum, v) => sum + v, 0) / signals.length;
  return Math.round(avg * 100);
}

async function assertLinkedOwnership(
  userId: string,
  linkedHabitId?: string | null,
  linkedBookId?: string | null
): Promise<void> {
  if (linkedHabitId) {
    const habitRes = await pool.query<{ id: string }>(
      `SELECT id FROM habits WHERE id = $1 AND user_id = $2`,
      [linkedHabitId, userId]
    );
    if (habitRes.rows.length === 0) {
      throw new LifeGoalError(404, 'Hábito vinculado não encontrado.');
    }
  }

  if (linkedBookId) {
    const bookRes = await pool.query<{ id: string }>(
      `SELECT id FROM books WHERE id = $1 AND user_id = $2`,
      [linkedBookId, userId]
    );
    if (bookRes.rows.length === 0) {
      throw new LifeGoalError(404, 'Livro vinculado não encontrado.');
    }
  }
}

function mapGoal(row: LifeGoalRow, subtasks: LifeGoalSubtask[]): LifeGoal {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    category: row.category,
    target_date: row.target_date,
    linked_habit_id: row.linked_habit_id,
    linked_habit_title: row.linked_habit_title,
    linked_habit_checkins: Number(row.linked_habit_checkins) || 0,
    linked_book_id: row.linked_book_id,
    linked_book_title: row.linked_book_title,
    linked_book_current_page: row.linked_book_current_page,
    linked_book_total_pages: row.linked_book_total_pages,
    target_count: Number(row.target_count),
    status: row.status,
    subtasks,
    progress_pct: computeProgressPct(row, subtasks),
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function listLifeGoalsForUser(userId: string): Promise<LifeGoal[]> {
  const [goalsRes, subtasksRes] = await Promise.all([
    pool.query<LifeGoalRow>(
      `SELECT lg.id,
              lg.user_id,
              lg.title,
              lg.category,
              TO_CHAR(lg.target_date, 'YYYY-MM-DD') AS target_date,
              lg.linked_habit_id,
              h.title AS linked_habit_title,
              COALESCE((
                SELECT COUNT(*)
                FROM habit_logs hl
                WHERE hl.habit_id = lg.linked_habit_id
                  AND hl.user_id = lg.user_id
                  AND hl.completed = TRUE
              ), 0) AS linked_habit_checkins,
              lg.linked_book_id,
              b.title AS linked_book_title,
              b.current_page AS linked_book_current_page,
              b.total_pages AS linked_book_total_pages,
              lg.target_count,
              lg.status,
              lg.created_at,
              lg.updated_at
       FROM life_goals lg
       LEFT JOIN habits h ON h.id = lg.linked_habit_id AND h.user_id = lg.user_id
       LEFT JOIN books b ON b.id = lg.linked_book_id AND b.user_id = lg.user_id
       WHERE lg.user_id = $1
       ORDER BY lg.status ASC, lg.created_at DESC`,
      [userId]
    ),
    pool.query<SubtaskRow>(
      `SELECT id, goal_id, user_id, title, completed, created_at
       FROM life_goal_subtasks
       WHERE user_id = $1
       ORDER BY created_at ASC`,
      [userId]
    ),
  ]);

  const subtasksByGoal = new Map<string, LifeGoalSubtask[]>();
  for (const s of subtasksRes.rows) {
    const list = subtasksByGoal.get(s.goal_id) ?? [];
    list.push({
      id: s.id,
      goal_id: s.goal_id,
      user_id: s.user_id,
      title: s.title,
      completed: s.completed,
      created_at: s.created_at.toISOString(),
    });
    subtasksByGoal.set(s.goal_id, list);
  }

  return goalsRes.rows.map((row) => mapGoal(row, subtasksByGoal.get(row.id) ?? []));
}

export async function createLifeGoalForUser(
  userId: string,
  input: CreateLifeGoalRequest
): Promise<LifeGoal> {
  await assertLinkedOwnership(userId, input.linked_habit_id, input.linked_book_id);

  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO life_goals (
       user_id, title, category, target_date, linked_habit_id, linked_book_id, target_count
     )
     VALUES ($1, $2, $3, $4::date, $5, $6, $7)
     RETURNING id`,
    [
      userId,
      input.title.trim(),
      input.category ?? 'pessoal',
      input.target_date ?? null,
      input.linked_habit_id ?? null,
      input.linked_book_id ?? null,
      input.target_count ?? 10,
    ]
  );

  const all = await listLifeGoalsForUser(userId);
  const created = all.find((g) => g.id === inserted.rows[0].id);
  if (!created) {
    throw new LifeGoalError(500, 'Erro ao carregar meta recém-criada.');
  }
  return created;
}

export async function updateLifeGoalForUser(
  goalId: string,
  userId: string,
  input: UpdateLifeGoalRequest
): Promise<LifeGoal | null> {
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM life_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  if (existing.rows.length === 0) return null;

  await assertLinkedOwnership(userId, input.linked_habit_id, input.linked_book_id);

  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;

  if (input.title !== undefined) {
    fields.push(`title = $${idx++}`);
    values.push(input.title.trim());
  }
  if (input.category !== undefined) {
    fields.push(`category = $${idx++}`);
    values.push(input.category);
  }
  if (input.target_date !== undefined) {
    fields.push(`target_date = $${idx++}::date`);
    values.push(input.target_date);
  }
  if (input.linked_habit_id !== undefined) {
    fields.push(`linked_habit_id = $${idx++}`);
    values.push(input.linked_habit_id);
  }
  if (input.linked_book_id !== undefined) {
    fields.push(`linked_book_id = $${idx++}`);
    values.push(input.linked_book_id);
  }
  if (input.target_count !== undefined) {
    fields.push(`target_count = $${idx++}`);
    values.push(input.target_count);
  }
  if (input.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(input.status);
  }

  if (fields.length > 0) {
    fields.push('updated_at = NOW()');
    values.push(goalId, userId);
    await pool.query(
      `UPDATE life_goals SET ${fields.join(', ')} WHERE id = $${idx++} AND user_id = $${idx}`,
      values
    );
  }

  const all = await listLifeGoalsForUser(userId);
  return all.find((g) => g.id === goalId) ?? null;
}

export async function deleteLifeGoalForUser(
  goalId: string,
  userId: string
): Promise<boolean> {
  const res = await pool.query(`DELETE FROM life_goals WHERE id = $1 AND user_id = $2`, [
    goalId,
    userId,
  ]);
  return (res.rowCount ?? 0) > 0;
}

export async function createSubtaskForUser(
  goalId: string,
  userId: string,
  title: string
): Promise<LifeGoalSubtask | null> {
  const goalCheck = await pool.query<{ id: string }>(
    `SELECT id FROM life_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  if (goalCheck.rows.length === 0) return null;

  const res = await pool.query<SubtaskRow>(
    `INSERT INTO life_goal_subtasks (goal_id, user_id, title)
     VALUES ($1, $2, $3)
     RETURNING id, goal_id, user_id, title, completed, created_at`,
    [goalId, userId, title.trim()]
  );
  const row = res.rows[0];
  return {
    id: row.id,
    goal_id: row.goal_id,
    user_id: row.user_id,
    title: row.title,
    completed: row.completed,
    created_at: row.created_at.toISOString(),
  };
}

export async function toggleSubtaskForUser(
  subtaskId: string,
  userId: string,
  completed: boolean
): Promise<LifeGoalSubtask | null> {
  const res = await pool.query<SubtaskRow>(
    `UPDATE life_goal_subtasks
     SET completed = $1
     WHERE id = $2 AND user_id = $3
     RETURNING id, goal_id, user_id, title, completed, created_at`,
    [completed, subtaskId, userId]
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    id: row.id,
    goal_id: row.goal_id,
    user_id: row.user_id,
    title: row.title,
    completed: row.completed,
    created_at: row.created_at.toISOString(),
  };
}

export async function deleteSubtaskForUser(
  subtaskId: string,
  userId: string
): Promise<boolean> {
  const res = await pool.query(
    `DELETE FROM life_goal_subtasks WHERE id = $1 AND user_id = $2`,
    [subtaskId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function listDreamBoardForUser(userId: string): Promise<DreamBoardItem[]> {
  const res = await pool.query<DreamRow>(
    `SELECT id, user_id, title, category, note, image_url, target_year, created_at
     FROM dream_board_items
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    title: r.title,
    category: r.category,
    note: r.note,
    image_url: r.image_url,
    target_year: r.target_year,
    created_at: r.created_at.toISOString(),
  }));
}

export async function createDreamBoardItemForUser(
  userId: string,
  input: CreateDreamBoardItemRequest
): Promise<DreamBoardItem> {
  const res = await pool.query<DreamRow>(
    `INSERT INTO dream_board_items (user_id, title, category, note, image_url, target_year)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, user_id, title, category, note, image_url, target_year, created_at`,
    [
      userId,
      input.title.trim(),
      input.category?.trim() || 'vida',
      input.note?.trim() || null,
      input.image_url ?? null,
      input.target_year ?? null,
    ]
  );
  const r = res.rows[0];
  return {
    id: r.id,
    user_id: r.user_id,
    title: r.title,
    category: r.category,
    note: r.note,
    image_url: r.image_url,
    target_year: r.target_year,
    created_at: r.created_at.toISOString(),
  };
}

export async function deleteDreamBoardItemForUser(
  itemId: string,
  userId: string
): Promise<boolean> {
  const res = await pool.query(
    `DELETE FROM dream_board_items WHERE id = $1 AND user_id = $2`,
    [itemId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}
