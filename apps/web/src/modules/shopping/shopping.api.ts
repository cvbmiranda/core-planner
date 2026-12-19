import type {
  CreateShoppingItemRequest,
  CreateShoppingListRequest,
  ShoppingItem,
  ShoppingList,
  UpdateShoppingItemRequest,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

const inFlightBootstrapByToken = new Map<string, Promise<ShoppingList[]>>();

async function request<T>(
  path: string,
  options: RequestInit & { token: string }
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  reqHeaders.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: reqHeaders,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | { message?: string }
    | null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.message ?? `Erro na requisição (${response.status})`
    );
  }

  return payload as T;
}

export async function fetchShoppingLists(token: string): Promise<ShoppingList[]> {
  const data = await request<{ lists: ShoppingList[] }>('/shopping/lists', { token });
  return data.lists;
}

export async function createShoppingListApi(
  token: string,
  input: CreateShoppingListRequest
): Promise<ShoppingList> {
  const data = await request<{ list: ShoppingList }>('/shopping/lists', {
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
  const data = await request<{ items: ShoppingItem[] }>(
    `/shopping/lists/${listId}/items`,
    { token }
  );
  return data.items;
}

export async function createShoppingItemApi(
  token: string,
  input: CreateShoppingItemRequest
): Promise<ShoppingItem> {
  const data = await request<{ item: ShoppingItem }>('/shopping/items', {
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
  const data = await request<{ item: ShoppingItem }>(`/shopping/items/${itemId}`, {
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
  await request<void>(`/shopping/items/${itemId}`, {
    method: 'DELETE',
    token,
  });
}
