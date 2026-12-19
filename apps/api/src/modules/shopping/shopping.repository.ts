import type {
  CreateShoppingItemRequest,
  ShoppingItem,
  ShoppingList,
  UpdateShoppingItemRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface ShoppingListRow {
  id: string;
  user_id: string;
  title: string;
  created_at: Date;
  updated_at: Date;
}

interface ShoppingItemRow {
  id: string;
  list_id: string;
  user_id: string;
  name: string;
  category: string;
  quantity: string;
  checked: boolean;
  created_at: Date;
  updated_at: Date;
}

function toShoppingList(row: ShoppingListRow): ShoppingList {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toShoppingItem(row: ShoppingItemRow): ShoppingItem {
  return {
    id: row.id,
    list_id: row.list_id,
    user_id: row.user_id,
    name: row.name,
    category: row.category,
    quantity: row.quantity,
    checked: row.checked,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function findShoppingListsByUser(userId: string): Promise<ShoppingList[]> {
  const result = await pool.query<ShoppingListRow>(
    `SELECT id, user_id, title, created_at, updated_at
     FROM shopping_lists
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [userId]
  );

  return result.rows.map(toShoppingList);
}

export async function findShoppingListByIdForUser(
  listId: string,
  userId: string
): Promise<ShoppingList | null> {
  const result = await pool.query<ShoppingListRow>(
    `SELECT id, user_id, title, created_at, updated_at
     FROM shopping_lists
     WHERE id = $1 AND user_id = $2`,
    [listId, userId]
  );

  return result.rows[0] ? toShoppingList(result.rows[0]) : null;
}

export async function createShoppingListForUser(
  userId: string,
  title: string
): Promise<ShoppingList> {
  const result = await pool.query<ShoppingListRow>(
    `INSERT INTO shopping_lists (user_id, title)
     VALUES ($1, $2)
     RETURNING id, user_id, title, created_at, updated_at`,
    [userId, title]
  );

  return toShoppingList(result.rows[0]);
}

export async function findShoppingItemsByListForUser(
  listId: string,
  userId: string
): Promise<ShoppingItem[]> {
  const result = await pool.query<ShoppingItemRow>(
    `SELECT id, list_id, user_id, name, category, quantity, checked, created_at, updated_at
     FROM shopping_items
     WHERE list_id = $1 AND user_id = $2
     ORDER BY checked ASC, category ASC, created_at ASC`,
    [listId, userId]
  );

  return result.rows.map(toShoppingItem);
}

export async function findShoppingItemsByUser(userId: string): Promise<ShoppingItem[]> {
  const result = await pool.query<ShoppingItemRow>(
    `SELECT id, list_id, user_id, name, category, quantity, checked, created_at, updated_at
     FROM shopping_items
     WHERE user_id = $1
     ORDER BY created_at ASC`,
    [userId]
  );

  return result.rows.map(toShoppingItem);
}

export async function findShoppingItemByIdForUser(
  itemId: string,
  userId: string
): Promise<ShoppingItem | null> {
  const result = await pool.query<ShoppingItemRow>(
    `SELECT id, list_id, user_id, name, category, quantity, checked, created_at, updated_at
     FROM shopping_items
     WHERE id = $1 AND user_id = $2`,
    [itemId, userId]
  );

  return result.rows[0] ? toShoppingItem(result.rows[0]) : null;
}

export async function createShoppingItemForUser(
  userId: string,
  input: Required<CreateShoppingItemRequest>
): Promise<ShoppingItem> {
  const result = await pool.query<ShoppingItemRow>(
    `INSERT INTO shopping_items (list_id, user_id, name, category, quantity)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, list_id, user_id, name, category, quantity, checked, created_at, updated_at`,
    [input.list_id, userId, input.name, input.category, input.quantity]
  );

  return toShoppingItem(result.rows[0]);
}

export async function updateShoppingItemForUser(
  itemId: string,
  userId: string,
  input: UpdateShoppingItemRequest
): Promise<ShoppingItem | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (input.category !== undefined) {
    values.push(input.category);
    sets.push(`category = $${values.length}`);
  }
  if (input.quantity !== undefined) {
    values.push(input.quantity);
    sets.push(`quantity = $${values.length}`);
  }
  if (input.checked !== undefined) {
    values.push(input.checked);
    sets.push(`checked = $${values.length}`);
  }

  if (sets.length === 0) {
    return findShoppingItemByIdForUser(itemId, userId);
  }

  sets.push('updated_at = NOW()');
  values.push(itemId, userId);

  const result = await pool.query<ShoppingItemRow>(
    `UPDATE shopping_items
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, list_id, user_id, name, category, quantity, checked, created_at, updated_at`,
    values
  );

  return result.rows[0] ? toShoppingItem(result.rows[0]) : null;
}

export async function deleteShoppingItemForUser(
  itemId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM shopping_items
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [itemId, userId]
  );

  return result.rowCount === 1;
}
