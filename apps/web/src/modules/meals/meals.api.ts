import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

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

export async function fetchMeals(token: string): Promise<MealEntry[]> {
  const data = await request<{ meals: MealEntry[] }>('/meals', { token });
  return data.meals;
}

export async function upsertMealApi(
  token: string,
  dayOfWeek: number,
  slot: MealSlot,
  input: UpsertMealEntryRequest
): Promise<MealEntry> {
  const data = await request<{ meal: MealEntry }>(`/meals/${dayOfWeek}/${slot}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(input),
  });
  return data.meal;
}

export async function deleteMealApi(token: string, mealId: string): Promise<void> {
  await request<void>(`/meals/${mealId}`, {
    method: 'DELETE',
    token,
  });
}
