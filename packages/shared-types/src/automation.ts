export type RecurrenceKind = 'finance_income' | 'finance_expense' | 'shopping_item';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';

export interface RecurrenceRule {
  id: string;
  user_id: string;
  kind: RecurrenceKind;
  title: string;
  category: string;
  amount_cents: number | null;
  quantity: string | null;
  shopping_list_id: string | null;
  frequency: RecurrenceFrequency;
  day_of_week: number | null;
  day_of_month: number | null;
  /** YYYY-MM-DD */
  start_date: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RecurrenceOccurrence {
  id: string;
  user_id: string;
  rule_id: string;
  /** YYYY-MM-DD */
  occurrence_date: string;
  generated_transaction_id: string | null;
  generated_shopping_item_id: string | null;
  created_at: string;
}

export interface CreateRecurrenceRuleRequest {
  kind: RecurrenceKind;
  title: string;
  category: string;
  amount_cents?: number | null;
  quantity?: string | null;
  shopping_list_id?: string | null;
  frequency: RecurrenceFrequency;
  day_of_week?: number | null;
  day_of_month?: number | null;
  start_date: string;
}

export interface UpdateRecurrenceRuleRequest {
  title?: string;
  category?: string;
  amount_cents?: number | null;
  quantity?: string | null;
  frequency?: RecurrenceFrequency;
  day_of_week?: number | null;
  day_of_month?: number | null;
  active?: boolean;
}

export interface GenerateRecurrencesRequest {
  /** Optional YYYY-MM target month; defaults to current month in user's timezone */
  month?: string;
}

export interface GenerateRecurrencesResponse {
  month: string;
  createdTransactions: number;
  createdShoppingItems: number;
  skippedCount: number;
}

export type ReminderModule =
  'habits' | 'finances' | 'shopping' | 'meals' | 'reading' | 'personal' | 'general';

export type ReminderChannel = 'in_app' | 'email';
export type ReminderStatus = 'pending' | 'done' | 'dismissed';

export interface Reminder {
  id: string;
  user_id: string;
  module: ReminderModule;
  title: string;
  notes: string | null;
  /** YYYY-MM-DD */
  remind_date: string;
  /** HH:MM */
  remind_time: string;
  channel: ReminderChannel;
  status: ReminderStatus;
  email_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateReminderRequest {
  module: ReminderModule;
  title: string;
  notes?: string | null;
  remind_date: string;
  remind_time?: string;
  channel?: ReminderChannel;
}

export interface UpdateReminderRequest {
  module?: ReminderModule;
  title?: string;
  notes?: string | null;
  remind_date?: string;
  remind_time?: string;
  channel?: ReminderChannel;
  status?: ReminderStatus;
}
