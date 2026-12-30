export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export interface MealEntry {
  id: string;
  user_id: string;
  /** 0 = Domingo, 1 = Segunda, ..., 6 = Sábado */
  day_of_week: number;
  meal_slot: MealSlot;
  title: string;
  notes: string | null;
  image_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertMealEntryRequest {
  title: string;
  notes?: string | null;
  image_url?: string | null;
}
