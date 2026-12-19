import type { PlanTier, UserDataExport } from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';
import { findTransactionsByUser } from '../finance/finance.repository.js';
import {
  findHabitLogsByUser,
  findHabitsByUser,
} from '../habits/habits.repository.js';
import { findMealEntriesByUser } from '../meals/meals.repository.js';
import { findPersonalNotesByUser } from '../personal/personal.repository.js';
import {
  findBooksByUser,
  findQuotesByUser,
} from '../reading/reading.repository.js';
import {
  findShoppingItemsByUser,
  findShoppingListsByUser,
} from '../shopping/shopping.repository.js';

interface PublicUserRow {
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  created_at: Date;
  updated_at: Date;
}

export async function exportUserData(userId: string): Promise<UserDataExport | null> {
  const result = await pool.query<PublicUserRow>(
    `SELECT id, email, name, plan_tier, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const [
    habits,
    habitLogs,
    transactions,
    shoppingLists,
    shoppingItems,
    books,
    bookQuotes,
    mealEntries,
    personalNotes,
  ] = await Promise.all([
    findHabitsByUser(userId, true),
    findHabitLogsByUser(userId),
    findTransactionsByUser(userId),
    findShoppingListsByUser(userId),
    findShoppingItemsByUser(userId),
    findBooksByUser(userId),
    findQuotesByUser(userId),
    findMealEntriesByUser(userId),
    findPersonalNotesByUser(userId),
  ]);

  return {
    exported_at: new Date().toISOString(),
    schema_version: '1.5',
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      plan_tier: row.plan_tier,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    },
    data: {
      habits,
      habit_logs: habitLogs,
      finances: transactions,
      shopping_lists: shoppingLists,
      shopping_items: shoppingItems,
      books,
      book_quotes: bookQuotes,
      meal_entries: mealEntries,
      personal_notes: personalNotes,
    },
  };
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM users
     WHERE id = $1
     RETURNING id`,
    [userId]
  );

  return result.rowCount === 1;
}
