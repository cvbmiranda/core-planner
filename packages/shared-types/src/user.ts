import type { RecurrenceOccurrence, RecurrenceRule, Reminder } from './automation.js';
import type { FinanceCategorizationRule } from './finance-import.js';
import type {
  FinanceBill,
  FinanceCategoryLimit,
  FinanceGoal,
  FinanceGoalEntry,
  FinanceInvestment,
  Transaction,
} from './finance.js';
import type { DailyCheckin, FocusSession, UrgentTask } from './focus.js';
import type { Habit, HabitLog } from './habit.js';
import type { MealEntry } from './meals.js';
import type { PersonalNote } from './personal.js';
import type { Book, BookQuote } from './reading.js';
import type { ShoppingItem, ShoppingList } from './shopping.js';
import type {
  DailyHealthLog,
  FastingSession,
  MedicationItem,
  MedicationLog,
  WorkoutLog,
} from './wellness.js';

export type PlanTier = 'free' | 'couple' | 'family' | 'pro';

export type OnboardingFocus =
  'habits' | 'finances' | 'shopping' | 'reading' | 'meals' | 'personal';

export type ToggleableModuleId = OnboardingFocus;

export type AccentColor =
  'indigo' | 'emerald' | 'sky' | 'amber' | 'violet' | 'rose' | 'slate';

export interface UserPreferences {
  timezone: string;
  accent_color?: AccentColor;
  avatar_url?: string | null;
  visible_modules?: ToggleableModuleId[];
  onboarding_focuses?: OnboardingFocus[];
  finance_vault_enabled?: boolean;
  onboarding_completed_at: string | null;
  onboarding_focus: OnboardingFocus | null;
  onboarding_goal: string | null;
}

export interface UpdateUserPreferencesRequest {
  timezone?: string;
  accent_color?: AccentColor;
  avatar_url?: string | null;
  visible_modules?: ToggleableModuleId[];
  onboarding_focuses?: OnboardingFocus[];
  onboarding_focus?: OnboardingFocus | null;
  onboarding_goal?: string | null;
  onboarding_completed?: boolean;
}

export interface User {
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  emailVerified: boolean;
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
  preferences?: UserPreferences;
  data: {
    habits: Habit[];
    habit_logs: HabitLog[];
    focus_sessions?: FocusSession[];
    urgent_tasks?: UrgentTask[];
    daily_checkins?: DailyCheckin[];
    finances: Transaction[];
    finance_category_limits?: FinanceCategoryLimit[];
    finance_goals?: FinanceGoal[];
    finance_goal_entries?: FinanceGoalEntry[];
    finance_bills?: FinanceBill[];
    finance_investments?: FinanceInvestment[];
    shopping_lists: ShoppingList[];
    shopping_items: ShoppingItem[];
    books: Book[];
    book_quotes: BookQuote[];
    meal_entries: MealEntry[];
    workout_logs?: WorkoutLog[];
    fasting_sessions?: FastingSession[];
    daily_health_logs?: DailyHealthLog[];
    medication_items?: MedicationItem[];
    medication_logs?: MedicationLog[];
    personal_notes: PersonalNote[];
    recurrence_rules?: RecurrenceRule[];
    recurrence_occurrences?: RecurrenceOccurrence[];
    reminders?: Reminder[];
    finance_categorization_rules?: FinanceCategorizationRule[];
  };
}
