import type { Transaction } from './finance.js';
import type { Habit, HabitLog } from './habit.js';
import type { MealEntry } from './meals.js';
import type { PersonalNote } from './personal.js';
import type { Book, BookQuote } from './reading.js';
import type { ShoppingItem, ShoppingList } from './shopping.js';

export type PlanTier = 'free' | 'pro';

export interface User {
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  created_at: string;
  updated_at: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  name: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface UserDataExport {
  exported_at: string;
  schema_version: string;
  user: User;
  data: {
    habits: Habit[];
    habit_logs: HabitLog[];
    finances: Transaction[];
    shopping_lists: ShoppingList[];
    shopping_items: ShoppingItem[];
    books: Book[];
    book_quotes: BookQuote[];
    meal_entries: MealEntry[];
    personal_notes: PersonalNote[];
  };
}
