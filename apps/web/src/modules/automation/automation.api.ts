import type {
  CreateRecurrenceRuleRequest,
  CreateReminderRequest,
  GenerateRecurrencesResponse,
  RecurrenceRule,
  Reminder,
  ReminderStatus,
  UpdateRecurrenceRuleRequest,
  UpdateReminderRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';

export async function fetchRecurrenceRules(token: string): Promise<RecurrenceRule[]> {
  const data = await apiRequest<{ recurrences: RecurrenceRule[] }>('/recurrences', {
    token,
  });
  return data.recurrences;
}

export async function createRecurrenceRuleApi(
  token: string,
  input: CreateRecurrenceRuleRequest
): Promise<RecurrenceRule> {
  const data = await apiRequest<{ recurrence: RecurrenceRule }>('/recurrences', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  invalidateCachePrefix('automation:');
  return data.recurrence;
}

export async function updateRecurrenceRuleApi(
  token: string,
  ruleId: string,
  input: UpdateRecurrenceRuleRequest
): Promise<RecurrenceRule> {
  const data = await apiRequest<{ recurrence: RecurrenceRule }>(
    `/recurrences/${ruleId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  invalidateCachePrefix('automation:');
  return data.recurrence;
}

export async function deleteRecurrenceRuleApi(
  token: string,
  ruleId: string
): Promise<void> {
  await apiRequest<void>(`/recurrences/${ruleId}`, {
    method: 'DELETE',
    token,
  });
  invalidateCachePrefix('automation:');
}

export async function generateRecurrencesApi(
  token: string,
  month?: string
): Promise<GenerateRecurrencesResponse> {
  const data = await apiRequest<GenerateRecurrencesResponse>('/recurrences/generate', {
    method: 'POST',
    token,
    body: JSON.stringify(month ? { month } : {}),
  });
  invalidateCachePrefix('finance:');
  invalidateCachePrefix('shopping:');
  invalidateCachePrefix('dashboard:');
  invalidateCachePrefix('automation:');
  return data;
}

export async function fetchReminders(
  token: string,
  status?: ReminderStatus
): Promise<Reminder[]> {
  const query = status ? `?${new URLSearchParams({ status }).toString()}` : '';
  const data = await apiRequest<{ reminders: Reminder[] }>(`/reminders${query}`, {
    token,
  });
  return data.reminders;
}

export async function createReminderApi(
  token: string,
  input: CreateReminderRequest
): Promise<Reminder> {
  const data = await apiRequest<{ reminder: Reminder }>('/reminders', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  invalidateCachePrefix('automation:');
  invalidateCachePrefix('dashboard:');
  return data.reminder;
}

export async function updateReminderApi(
  token: string,
  reminderId: string,
  input: UpdateReminderRequest
): Promise<Reminder> {
  const data = await apiRequest<{ reminder: Reminder }>(`/reminders/${reminderId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  invalidateCachePrefix('automation:');
  invalidateCachePrefix('dashboard:');
  return data.reminder;
}

export async function deleteReminderApi(
  token: string,
  reminderId: string
): Promise<void> {
  await apiRequest<void>(`/reminders/${reminderId}`, {
    method: 'DELETE',
    token,
  });
  invalidateCachePrefix('automation:');
  invalidateCachePrefix('dashboard:');
}

export async function sendReminderEmailApi(
  token: string,
  reminderId: string
): Promise<Reminder> {
  const data = await apiRequest<{ reminder: Reminder }>(
    `/reminders/${reminderId}/send-email`,
    {
      method: 'POST',
      token,
    }
  );
  invalidateCachePrefix('automation:');
  return data.reminder;
}
