import type { MealEntry, MealSlot } from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface MealEntryRow {
  id: string;
  user_id: string;
  day_of_week: number;
  meal_slot: MealSlot;
  title: string;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

function toMealEntry(row: MealEntryRow): MealEntry {
  return {
    id: row.id,
    user_id: row.user_id,
    day_of_week: Number(row.day_of_week),
    meal_slot: row.meal_slot,
    title: row.title,
    notes: row.notes,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findMealEntriesByUser(userId: string): Promise<MealEntry[]> {
  const result = await pool.query<MealEntryRow>(
    `SELECT id, user_id, day_of_week, meal_slot, title, notes, created_at, updated_at
     FROM meal_entries
     WHERE user_id = $1
     ORDER BY
       day_of_week ASC,
       CASE meal_slot
         WHEN 'breakfast' THEN 0
         WHEN 'lunch' THEN 1
         WHEN 'snack' THEN 2
         WHEN 'dinner' THEN 3
       END ASC`,
    [userId]
  );

  return result.rows.map(toMealEntry);
}

export async function upsertMealEntryForUser(
  userId: string,
  dayOfWeek: number,
  mealSlot: MealSlot,
  title: string,
  notes: string | null
): Promise<MealEntry> {
  const result = await pool.query<MealEntryRow>(
    `INSERT INTO meal_entries (user_id, day_of_week, meal_slot, title, notes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, day_of_week, meal_slot)
     DO UPDATE SET title = EXCLUDED.title, notes = EXCLUDED.notes, updated_at = NOW()
     RETURNING id, user_id, day_of_week, meal_slot, title, notes, created_at, updated_at`,
    [userId, dayOfWeek, mealSlot, title, notes]
  );

  return toMealEntry(result.rows[0]);
}

export async function deleteMealEntryForUser(
  mealId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM meal_entries
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [mealId, userId]
  );

  return result.rowCount === 1;
}
