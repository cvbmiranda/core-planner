import type {
  CreateShoppingItemRequest,
  CreateShoppingListRequest,
  ShoppingItem,
  ShoppingList,
  UpdateShoppingItemRequest,
} from '@core-planner/shared-types';
import {
  createShoppingItemForUser,
  createShoppingListForUser,
  deleteShoppingItemForUser,
  findShoppingItemsByListForUser,
  findShoppingListByIdForUser,
  findShoppingListsByUser,
  updateShoppingItemForUser,
} from './shopping.repository.js';

export class ShoppingError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'ShoppingError';
  }
}

export async function listShoppingLists(userId: string): Promise<ShoppingList[]> {
  return findShoppingListsByUser(userId);
}

export async function createShoppingList(
  userId: string,
  input: CreateShoppingListRequest
): Promise<ShoppingList> {
  return createShoppingListForUser(userId, input.title.trim());
}

export async function listShoppingItems(
  listId: string,
  userId: string
): Promise<ShoppingItem[]> {
  const list = await findShoppingListByIdForUser(listId, userId);
  if (!list) {
    throw new ShoppingError(404, 'Shopping list not found.');
  }

  return findShoppingItemsByListForUser(listId, userId);
}

export async function createShoppingItem(
  userId: string,
  input: CreateShoppingItemRequest
): Promise<ShoppingItem> {
  const list = await findShoppingListByIdForUser(input.list_id, userId);
  if (!list) {
    throw new ShoppingError(404, 'Shopping list not found.');
  }

  const quantity = input.quantity?.trim() || '1';
  return createShoppingItemForUser(userId, {
    list_id: input.list_id,
    name: input.name.trim(),
    category: input.category.trim(),
    quantity,
  });
}

export async function updateShoppingItem(
  itemId: string,
  userId: string,
  input: UpdateShoppingItemRequest
): Promise<ShoppingItem> {
  const normalized: UpdateShoppingItemRequest = {};

  if (input.name !== undefined) {
    normalized.name = input.name.trim();
  }
  if (input.category !== undefined) {
    normalized.category = input.category.trim();
  }
  if (input.quantity !== undefined) {
    normalized.quantity = input.quantity.trim() || '1';
  }
  if (input.checked !== undefined) {
    normalized.checked = input.checked;
  }

  const updated = await updateShoppingItemForUser(itemId, userId, normalized);
  if (!updated) {
    throw new ShoppingError(404, 'Shopping item not found.');
  }

  return updated;
}

export async function deleteShoppingItem(itemId: string, userId: string): Promise<void> {
  const deleted = await deleteShoppingItemForUser(itemId, userId);
  if (!deleted) {
    throw new ShoppingError(404, 'Shopping item not found.');
  }
}
