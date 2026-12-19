import type {
  CreatePersonalNoteRequest,
  PersonalNote,
  PersonalNoteKind,
  UpdatePersonalNoteRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface PersonalNoteRow {
  id: string;
  user_id: string;
  kind: PersonalNoteKind;
  title: string;
  content: string;
  created_at: Date;
  updated_at: Date;
}

function toPersonalNote(row: PersonalNoteRow): PersonalNote {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind,
    title: row.title,
    content: row.content,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findPersonalNotesByUser(
  userId: string,
  kind?: PersonalNoteKind
): Promise<PersonalNote[]> {
  const result = await pool.query<PersonalNoteRow>(
    kind
      ? `SELECT id, user_id, kind, title, content, created_at, updated_at
         FROM personal_notes
         WHERE user_id = $1 AND kind = $2
         ORDER BY created_at ASC, id ASC`
      : `SELECT id, user_id, kind, title, content, created_at, updated_at
         FROM personal_notes
         WHERE user_id = $1
         ORDER BY created_at ASC, id ASC`,
    kind ? [userId, kind] : [userId]
  );

  return result.rows.map(toPersonalNote);
}

export async function findQuoteCandidatesByUser(
  userId: string
): Promise<PersonalNote[]> {
  const result = await pool.query<PersonalNoteRow>(
    `SELECT id, user_id, kind, title, content, created_at, updated_at
     FROM personal_notes
     WHERE user_id = $1 AND kind IN ('motivation', 'affirmation')
     ORDER BY created_at ASC, id ASC`,
    [userId]
  );

  return result.rows.map(toPersonalNote);
}

export async function findPersonalNoteByIdForUser(
  noteId: string,
  userId: string
): Promise<PersonalNote | null> {
  const result = await pool.query<PersonalNoteRow>(
    `SELECT id, user_id, kind, title, content, created_at, updated_at
     FROM personal_notes
     WHERE id = $1 AND user_id = $2`,
    [noteId, userId]
  );

  return result.rows[0] ? toPersonalNote(result.rows[0]) : null;
}

export async function createPersonalNoteForUser(
  userId: string,
  input: CreatePersonalNoteRequest
): Promise<PersonalNote> {
  const result = await pool.query<PersonalNoteRow>(
    `INSERT INTO personal_notes (user_id, kind, title, content)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, kind, title, content, created_at, updated_at`,
    [userId, input.kind, input.title, input.content]
  );

  return toPersonalNote(result.rows[0]);
}

export async function updatePersonalNoteForUser(
  noteId: string,
  userId: string,
  input: UpdatePersonalNoteRequest
): Promise<PersonalNote | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.kind !== undefined) {
    values.push(input.kind);
    sets.push(`kind = $${values.length}`);
  }
  if (input.title !== undefined) {
    values.push(input.title);
    sets.push(`title = $${values.length}`);
  }
  if (input.content !== undefined) {
    values.push(input.content);
    sets.push(`content = $${values.length}`);
  }

  if (sets.length === 0) {
    return findPersonalNoteByIdForUser(noteId, userId);
  }

  sets.push('updated_at = NOW()');
  values.push(noteId, userId);

  const result = await pool.query<PersonalNoteRow>(
    `UPDATE personal_notes
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, kind, title, content, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toPersonalNote(result.rows[0]) : null;
}

export async function deletePersonalNoteForUser(
  noteId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM personal_notes
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [noteId, userId]
  );

  return result.rowCount === 1;
}
