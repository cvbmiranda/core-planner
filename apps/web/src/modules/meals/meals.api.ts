import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchMeals(token: string): Promise<MealEntry[]> {
  const data = await apiRequest<{ meals: MealEntry[] }>('/meals', { token });
  return data.meals;
}

export async function upsertMealApi(
  token: string,
  dayOfWeek: number,
  slot: MealSlot,
  input: UpsertMealEntryRequest
): Promise<MealEntry> {
  const data = await apiRequest<{ meal: MealEntry }>(`/meals/${dayOfWeek}/${slot}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(input),
  });
  return data.meal;
}

export async function deleteMealApi(token: string, mealId: string): Promise<void> {
  await apiRequest<void>(`/meals/${mealId}`, {
    method: 'DELETE',
    token,
  });
}
