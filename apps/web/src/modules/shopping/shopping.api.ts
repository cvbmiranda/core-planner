import type {
  CreateShoppingItemRequest,
  CreateShoppingListRequest,
  ShoppingItem,
  ShoppingList,
  UpdateShoppingItemRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

const inFlightBootstrapByToken = new Map<string, Promise<ShoppingList[]>>();

export async function fetchShoppingLists(token: string): Promise<ShoppingList[]> {
  const data = await apiRequest<{ lists: ShoppingList[] }>('/shopping/lists', { token });
  return data.lists;
}

export async function createShoppingListApi(
  token: string,
  input: CreateShoppingListRequest
): Promise<ShoppingList> {
  const data = await apiRequest<{ list: ShoppingList }>('/shopping/lists', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.list;
}

/**
 * Loads the user's shopping lists and creates a default "Mercado" list if empty.
 * Deduplicates concurrent calls per token so React StrictMode never creates duplicates.
 */
export function ensureDefaultShoppingList(token: string): Promise<ShoppingList[]> {
  const existingPromise = inFlightBootstrapByToken.get(token);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async () => {
    const lists = await fetchShoppingLists(token);
    if (lists.length > 0) {
      return lists;
    }
    const created = await createShoppingListApi(token, { title: 'Mercado' });
    return [created];
  })().finally(() => {
    inFlightBootstrapByToken.delete(token);
  });

  inFlightBootstrapByToken.set(token, promise);
  return promise;
}

export async function fetchShoppingItems(
  token: string,
  listId: string
): Promise<ShoppingItem[]> {
  const data = await apiRequest<{ items: ShoppingItem[] }>(
    `/shopping/lists/${listId}/items`,
    { token }
  );
  return data.items;
}

export async function createShoppingItemApi(
  token: string,
  input: CreateShoppingItemRequest
): Promise<ShoppingItem> {
  const data = await apiRequest<{ item: ShoppingItem }>('/shopping/items', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function updateShoppingItemApi(
  token: string,
  itemId: string,
  input: UpdateShoppingItemRequest
): Promise<ShoppingItem> {
  const data = await apiRequest<{ item: ShoppingItem }>(`/shopping/items/${itemId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function deleteShoppingItemApi(
  token: string,
  itemId: string
): Promise<void> {
  await apiRequest<void>(`/shopping/items/${itemId}`, {
    method: 'DELETE',
    token,
  });
}
