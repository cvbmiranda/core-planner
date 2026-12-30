import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type {
  AccentColor,
  OnboardingFocus,
  PlanTier,
  ToggleableModuleId,
  UpdateUserPreferencesRequest,
  User,
  UserDataExport,
  UserPreferences,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';
import {
  findRecurrenceOccurrencesByUser,
  findRecurrenceRulesByUser,
  findRemindersByUser,
} from '../automation/automation.repository.js';
import { findCategorizationRulesByUser } from '../finance/finance-import.repository.js';
import {
  findAllGoalEntriesByUser,
  findCategoryLimitsByUser,
  findFinanceBillsByUser,
  findFinanceGoalsByUser,
  findFinanceInvestmentsByUser,
} from '../finance/finance-planning.repository.js';
import { findTransactionsByUser } from '../finance/finance.repository.js';
import {
  findDailyCheckinsByUser,
  findFocusSessionsByUser,
  findUrgentTasksByUser,
} from '../focus/focus.repository.js';
import { findHabitLogsByUser, findHabitsByUser } from '../habits/habits.repository.js';
import { findMealEntriesByUser } from '../meals/meals.repository.js';
import { findPersonalNotesByUser } from '../personal/personal.repository.js';
import { findBooksByUser, findQuotesByUser } from '../reading/reading.repository.js';
import {
  findShoppingItemsByUser,
  findShoppingListsByUser,
} from '../shopping/shopping.repository.js';
import {
  findDailyHealthLogsByUser,
  findFastingSessionsByUser,
  findMedicationItemsByUser,
  findMedicationLogsByUser,
  findWorkoutsByUser,
} from '../wellness/wellness.repository.js';

interface PublicUserRow {
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  email_verified_at: Date | null;
  timezone: string;
  accent_color: AccentColor;
  avatar_url: string | null;
  visible_modules: ToggleableModuleId[] | null;
  onboarding_focuses: OnboardingFocus[] | null;
  finance_pin_hash: string | null;
  onboarding_completed_at: Date | null;
  onboarding_focus: OnboardingFocus | null;
  onboarding_goal: string | null;
  created_at: Date;
  updated_at: Date;
}

interface UserPreferencesRow {
  timezone: string;
  accent_color: AccentColor;
  avatar_url: string | null;
  visible_modules: ToggleableModuleId[] | null;
  onboarding_focuses: OnboardingFocus[] | null;
  finance_pin_hash: string | null;
  onboarding_completed_at: Date | null;
  onboarding_focus: OnboardingFocus | null;
  onboarding_goal: string | null;
}

const DEFAULT_VISIBLE_MODULES: ToggleableModuleId[] = [
  'habits',
  'finances',
  'shopping',
  'reading',
  'meals',
  'personal',
];

const VAULT_SCRYPT_PARAMS = {
  N: 131072,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 256 * 1024 * 1024,
};

export class FinanceVaultError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'FinanceVaultError';
  }
}

function hashVaultPin(pin: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(pin, salt, VAULT_SCRYPT_PARAMS.keylen, {
    N: VAULT_SCRYPT_PARAMS.N,
    r: VAULT_SCRYPT_PARAMS.r,
    p: VAULT_SCRYPT_PARAMS.p,
    maxmem: VAULT_SCRYPT_PARAMS.maxmem,
  }).toString('hex');
  return `v1$${VAULT_SCRYPT_PARAMS.N}$${VAULT_SCRYPT_PARAMS.r}$${VAULT_SCRYPT_PARAMS.p}$${salt}$${derived}`;
}

function verifyVaultPinHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'v1') {
    return false;
  }
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];
  if (!Number.isSafeInteger(N) || !Number.isSafeInteger(r) || !Number.isSafeInteger(p)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = scryptSync(pin, salt, expectedBuf.length, {
    N,
    r,
    p,
    maxmem: 256 * 1024 * 1024,
  });
  return (
    derivedBuf.length === expectedBuf.length && timingSafeEqual(derivedBuf, expectedBuf)
  );
}

function toPreferences(row: UserPreferencesRow): UserPreferences {
  const focuses =
    row.onboarding_focuses && row.onboarding_focuses.length > 0
      ? row.onboarding_focuses
      : row.onboarding_focus
        ? [row.onboarding_focus]
        : [];
  return {
    timezone: row.timezone,
    accent_color: row.accent_color,
    avatar_url: row.avatar_url ?? null,
    visible_modules: row.visible_modules ?? DEFAULT_VISIBLE_MODULES,
    onboarding_focuses: focuses,
    finance_vault_enabled: row.finance_pin_hash !== null,
    onboarding_completed_at: row.onboarding_completed_at
      ? row.onboarding_completed_at.toISOString()
      : null,
    onboarding_focus: row.onboarding_focus,
    onboarding_goal: row.onboarding_goal,
  };
}

export function isValidIanaTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export async function getUserPreferences(
  userId: string
): Promise<UserPreferences | null> {
  const result = await pool.query<UserPreferencesRow>(
    `SELECT timezone, accent_color, avatar_url, visible_modules, onboarding_focuses,
            finance_pin_hash, onboarding_completed_at, onboarding_focus, onboarding_goal
     FROM users
     WHERE id = $1`,
    [userId]
  );

  return result.rows[0] ? toPreferences(result.rows[0]) : null;
}

export async function updateUserPreferences(
  userId: string,
  input: UpdateUserPreferencesRequest
): Promise<UserPreferences | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.timezone !== undefined) {
    values.push(input.timezone);
    sets.push(`timezone = $${values.length}`);
  }
  if (input.accent_color !== undefined) {
    values.push(input.accent_color);
    sets.push(`accent_color = $${values.length}`);
  }
  if (input.avatar_url !== undefined) {
    values.push(input.avatar_url);
    sets.push(`avatar_url = $${values.length}`);
  }
  if (input.visible_modules !== undefined) {
    const deduped = Array.from(new Set(input.visible_modules));
    values.push(deduped);
    sets.push(`visible_modules = $${values.length}::text[]`);
  }
  if (input.onboarding_focuses !== undefined) {
    const dedupedFocuses = Array.from(new Set(input.onboarding_focuses));
    values.push(dedupedFocuses);
    sets.push(`onboarding_focuses = $${values.length}::text[]`);
    if (input.onboarding_focus === undefined) {
      values.push(dedupedFocuses[0] ?? null);
      sets.push(`onboarding_focus = $${values.length}`);
    }
  }
  if (input.onboarding_focus !== undefined) {
    values.push(input.onboarding_focus);
    sets.push(`onboarding_focus = $${values.length}`);
  }
  if (input.onboarding_goal !== undefined) {
    values.push(input.onboarding_goal ? input.onboarding_goal.trim() || null : null);
    sets.push(`onboarding_goal = $${values.length}`);
  }
  if (input.onboarding_completed !== undefined) {
    sets.push(
      input.onboarding_completed
        ? 'onboarding_completed_at = COALESCE(onboarding_completed_at, NOW())'
        : 'onboarding_completed_at = NULL'
    );
  }

  if (sets.length === 0) {
    return getUserPreferences(userId);
  }

  values.push(userId);
  const result = await pool.query<UserPreferencesRow>(
    `UPDATE users
     SET ${sets.join(', ')}
     WHERE id = $${values.length}
     RETURNING timezone, accent_color, avatar_url, visible_modules, onboarding_focuses,
               finance_pin_hash, onboarding_completed_at, onboarding_focus, onboarding_goal`,
    values
  );

  return result.rows[0] ? toPreferences(result.rows[0]) : null;
}

export async function setFinanceVaultPin(
  userId: string,
  newPin: string,
  currentPin?: string
): Promise<UserPreferences> {
  const existing = await pool.query<{ finance_pin_hash: string | null }>(
    `SELECT finance_pin_hash FROM users WHERE id = $1`,
    [userId]
  );
  const row = existing.rows[0];
  if (!row) {
    throw new FinanceVaultError(404, 'Conta de usuário não encontrada.');
  }

  if (row.finance_pin_hash !== null) {
    if (!currentPin || !verifyVaultPinHash(currentPin, row.finance_pin_hash)) {
      throw new FinanceVaultError(401, 'PIN atual do cofre financeiro incorreto.');
    }
  }

  const nextHash = hashVaultPin(newPin);
  const updated = await pool.query<UserPreferencesRow>(
    `UPDATE users
     SET finance_pin_hash = $1
     WHERE id = $2
     RETURNING timezone, accent_color, avatar_url, visible_modules, onboarding_focuses,
               finance_pin_hash, onboarding_completed_at, onboarding_focus, onboarding_goal`,
    [nextHash, userId]
  );
  return toPreferences(updated.rows[0]);
}

export async function verifyFinanceVaultPin(
  userId: string,
  pin: string
): Promise<boolean> {
  const existing = await pool.query<{ finance_pin_hash: string | null }>(
    `SELECT finance_pin_hash FROM users WHERE id = $1`,
    [userId]
  );
  const row = existing.rows[0];
  if (!row) {
    throw new FinanceVaultError(404, 'Conta de usuário não encontrada.');
  }
  if (!row.finance_pin_hash) {
    return true;
  }
  return verifyVaultPinHash(pin, row.finance_pin_hash);
}

export async function disableFinanceVaultPin(
  userId: string,
  currentPin: string
): Promise<UserPreferences> {
  const existing = await pool.query<{ finance_pin_hash: string | null }>(
    `SELECT finance_pin_hash FROM users WHERE id = $1`,
    [userId]
  );
  const row = existing.rows[0];
  if (!row) {
    throw new FinanceVaultError(404, 'Conta de usuário não encontrada.');
  }
  if (
    row.finance_pin_hash !== null &&
    !verifyVaultPinHash(currentPin, row.finance_pin_hash)
  ) {
    throw new FinanceVaultError(401, 'PIN atual do cofre financeiro incorreto.');
  }

  const updated = await pool.query<UserPreferencesRow>(
    `UPDATE users
     SET finance_pin_hash = NULL
     WHERE id = $1
     RETURNING timezone, accent_color, avatar_url, visible_modules, onboarding_focuses,
               finance_pin_hash, onboarding_completed_at, onboarding_focus, onboarding_goal`,
    [userId]
  );
  return toPreferences(updated.rows[0]);
}

export async function getUserProfile(userId: string): Promise<User | null> {
  const result = await pool.query<
    Pick<
      PublicUserRow,
      | 'id'
      | 'email'
      | 'name'
      | 'plan_tier'
      | 'email_verified_at'
      | 'created_at'
      | 'updated_at'
    >
  >(
    `SELECT id, email, name, plan_tier, email_verified_at, created_at, updated_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan_tier: row.plan_tier,
    emailVerified: row.email_verified_at !== null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function exportUserData(userId: string): Promise<UserDataExport | null> {
  const result = await pool.query<PublicUserRow>(
    `SELECT id, email, name, plan_tier, email_verified_at, timezone, accent_color,
            avatar_url, visible_modules, onboarding_focuses, finance_pin_hash,
            onboarding_completed_at, onboarding_focus, onboarding_goal,
            created_at, updated_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const [
    habits,
    habitLogs,
    focusSessions,
    urgentTasks,
    dailyCheckins,
    transactions,
    financeCategoryLimits,
    financeGoals,
    financeGoalEntries,
    financeBills,
    financeInvestments,
    shoppingLists,
    shoppingItems,
    books,
    bookQuotes,
    mealEntries,
    workoutLogs,
    fastingSessions,
    dailyHealthLogs,
    medicationItems,
    medicationLogs,
    personalNotes,
    recurrenceRules,
    recurrenceOccurrences,
    reminders,
    financeCategorizationRules,
  ] = await Promise.all([
    findHabitsByUser(userId, true),
    findHabitLogsByUser(userId),
    findFocusSessionsByUser(userId),
    findUrgentTasksByUser(userId),
    findDailyCheckinsByUser(userId),
    findTransactionsByUser(userId),
    findCategoryLimitsByUser(userId),
    findFinanceGoalsByUser(userId),
    findAllGoalEntriesByUser(userId),
    findFinanceBillsByUser(userId),
    findFinanceInvestmentsByUser(userId),
    findShoppingListsByUser(userId),
    findShoppingItemsByUser(userId),
    findBooksByUser(userId),
    findQuotesByUser(userId),
    findMealEntriesByUser(userId),
    findWorkoutsByUser(userId),
    findFastingSessionsByUser(userId),
    findDailyHealthLogsByUser(userId),
    findMedicationItemsByUser(userId),
    findMedicationLogsByUser(userId),
    findPersonalNotesByUser(userId),
    findRecurrenceRulesByUser(userId),
    findRecurrenceOccurrencesByUser(userId),
    findRemindersByUser(userId),
    findCategorizationRulesByUser(userId),
  ]);

  return {
    exported_at: new Date().toISOString(),
    schema_version: '2.0',
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      plan_tier: row.plan_tier,
      emailVerified: row.email_verified_at !== null,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    },
    preferences: toPreferences(row),
    data: {
      habits,
      habit_logs: habitLogs,
      focus_sessions: focusSessions,
      urgent_tasks: urgentTasks,
      daily_checkins: dailyCheckins,
      finances: transactions,
      finance_category_limits: financeCategoryLimits,
      finance_goals: financeGoals,
      finance_goal_entries: financeGoalEntries,
      finance_bills: financeBills,
      finance_investments: financeInvestments,
      shopping_lists: shoppingLists,
      shopping_items: shoppingItems,
      books,
      book_quotes: bookQuotes,
      meal_entries: mealEntries,
      workout_logs: workoutLogs,
      fasting_sessions: fastingSessions,
      daily_health_logs: dailyHealthLogs,
      medication_items: medicationItems,
      medication_logs: medicationLogs,
      personal_notes: personalNotes,
      recurrence_rules: recurrenceRules,
      recurrence_occurrences: recurrenceOccurrences,
      reminders,
      finance_categorization_rules: financeCategorizationRules,
    },
  };
}

export async function deleteUserAccount(userId: string): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM users
     WHERE id = $1
     RETURNING id`,
    [userId]
  );

  return result.rowCount === 1;
}
