import type {
  CreateMediaItemRequest,
  MediaItem,
  MediaKind,
  MediaStatus,
  UpdateMediaItemRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface MediaItemRow {
  id: string;
  user_id: string;
  kind: MediaKind;
  title: string;
  subtitle: string | null;
  status: MediaStatus;
  progress_current: number;
  progress_total: number;
  progress_unit: string;
  rating: number | null;
  cover_image_url: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

function toMediaItem(row: MediaItemRow): MediaItem {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind,
    title: row.title,
    subtitle: row.subtitle,
    status: row.status,
    progress_current: Number(row.progress_current),
    progress_total: Number(row.progress_total),
    progress_unit: row.progress_unit,
    rating: row.rating === null ? null : Number(row.rating),
    cover_image_url: row.cover_image_url ?? null,
    notes: row.notes,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findMediaItemsByUser(
  userId: string,
  kind?: MediaKind
): Promise<MediaItem[]> {
  if (kind) {
    const result = await pool.query<MediaItemRow>(
      `SELECT id, user_id, kind, title, subtitle, status,
              progress_current, progress_total, progress_unit,
              rating, cover_image_url, notes, created_at, updated_at
       FROM media_items
       WHERE user_id = $1 AND kind = $2
       ORDER BY
         CASE status WHEN 'in_progress' THEN 0 WHEN 'backlog' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END ASC,
         updated_at DESC`,
      [userId, kind]
    );
    return result.rows.map(toMediaItem);
  }

  const result = await pool.query<MediaItemRow>(
    `SELECT id, user_id, kind, title, subtitle, status,
            progress_current, progress_total, progress_unit,
            rating, cover_image_url, notes, created_at, updated_at
     FROM media_items
     WHERE user_id = $1
     ORDER BY updated_at DESC`,
    [userId]
  );
  return result.rows.map(toMediaItem);
}

export async function createMediaItemForUser(
  userId: string,
  input: CreateMediaItemRequest
): Promise<MediaItem> {
  const defaultTotal = input.kind === 'movie' ? 120 : input.kind === 'series' ? 10 : 100;
  const total = Math.max(1, input.progress_total ?? defaultTotal);
  const current = Math.min(total, Math.max(0, input.progress_current ?? 0));
  const defaultUnit =
    input.kind === 'movie' ? 'min' : input.kind === 'series' ? 'ep' : '%';
  const status: MediaStatus =
    input.status ??
    (current >= total ? 'completed' : current > 0 ? 'in_progress' : 'backlog');

  const result = await pool.query<MediaItemRow>(
    `INSERT INTO media_items (
       user_id, kind, title, subtitle, status,
       progress_current, progress_total, progress_unit,
       rating, cover_image_url, notes
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, user_id, kind, title, subtitle, status,
               progress_current, progress_total, progress_unit,
               rating, cover_image_url, notes, created_at, updated_at`,
    [
      userId,
      input.kind,
      input.title.trim(),
      input.subtitle ? input.subtitle.trim() || null : null,
      status,
      current,
      total,
      input.progress_unit?.trim() || defaultUnit,
      input.rating ?? null,
      input.cover_image_url ?? null,
      input.notes ? input.notes.trim() || null : null,
    ]
  );
  return toMediaItem(result.rows[0]);
}

export async function updateMediaItemForUser(
  itemId: string,
  userId: string,
  input: UpdateMediaItemRequest
): Promise<MediaItem | null> {
  const existingRes = await pool.query<MediaItemRow>(
    `SELECT id, user_id, kind, title, subtitle, status,
            progress_current, progress_total, progress_unit,
            rating, cover_image_url, notes, created_at, updated_at
     FROM media_items
     WHERE id = $1 AND user_id = $2`,
    [itemId, userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) return null;

  const nextTotal =
    input.progress_total !== undefined
      ? Math.max(1, input.progress_total)
      : Number(existing.progress_total);
  const rawCurrent =
    input.progress_current !== undefined
      ? Math.max(0, input.progress_current)
      : Number(existing.progress_current);
  const nextCurrent = Math.min(nextTotal, rawCurrent);

  const nextStatus: MediaStatus =
    input.status ??
    (nextCurrent >= nextTotal && existing.status !== 'dropped'
      ? 'completed'
      : existing.status);

  const result = await pool.query<MediaItemRow>(
    `UPDATE media_items
     SET title = $1,
         subtitle = $2,
         status = $3,
         progress_current = $4,
         progress_total = $5,
         progress_unit = $6,
         rating = $7,
         cover_image_url = $8,
         notes = $9,
         updated_at = NOW()
     WHERE id = $10 AND user_id = $11
     RETURNING id, user_id, kind, title, subtitle, status,
               progress_current, progress_total, progress_unit,
               rating, cover_image_url, notes, created_at, updated_at`,
    [
      input.title !== undefined ? input.title.trim() : existing.title,
      input.subtitle !== undefined
        ? input.subtitle
          ? input.subtitle.trim() || null
          : null
        : existing.subtitle,
      nextStatus,
      nextCurrent,
      nextTotal,
      input.progress_unit !== undefined
        ? input.progress_unit.trim() || existing.progress_unit
        : existing.progress_unit,
      input.rating !== undefined ? input.rating : existing.rating,
      input.cover_image_url !== undefined
        ? input.cover_image_url
        : existing.cover_image_url,
      input.notes !== undefined
        ? input.notes
          ? input.notes.trim() || null
          : null
        : existing.notes,
      itemId,
      userId,
    ]
  );

  return result.rows[0] ? toMediaItem(result.rows[0]) : null;
}

export async function deleteMediaItemForUser(
  itemId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM media_items WHERE id = $1 AND user_id = $2 RETURNING id`,
    [itemId, userId]
  );
  return result.rowCount === 1;
}
