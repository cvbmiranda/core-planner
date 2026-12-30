import type {
  MealEntry,
  MealSlot,
  UpsertMealEntryRequest,
} from '@core-planner/shared-types';
import {
  deleteMealEntryForUser,
  findMealEntriesByUser,
  upsertMealEntryForUser,
} from './meals.repository.js';

export class MealsError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'MealsError';
  }
}

export async function listMeals(userId: string): Promise<MealEntry[]> {
  return findMealEntriesByUser(userId);
}

export async function upsertMeal(
  userId: string,
  dayOfWeek: number,
  mealSlot: MealSlot,
  input: UpsertMealEntryRequest
): Promise<MealEntry> {
  const trimmedTitle = input.title.trim();
  const trimmedNotes = input.notes ? input.notes.trim() : null;

  return upsertMealEntryForUser(
    userId,
    dayOfWeek,
    mealSlot,
    trimmedTitle,
    trimmedNotes,
    input.image_url
  );
}

export async function deleteMeal(mealId: string, userId: string): Promise<void> {
  const deleted = await deleteMealEntryForUser(mealId, userId);
  if (!deleted) {
    throw new MealsError(404, 'Meal entry not found.');
  }
}
