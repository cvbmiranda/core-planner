import type {
  AuthResponse,
  CreateHabitRequest,
  Habit,
  HabitLog,
  LoginRequest,
  RegisterRequest,
  UpdateHabitRequest,
} from '@core-planner/shared-types';
import { ApiError, apiRequest } from '../../shared/api/http';

export { ApiError };

export function registerAccount(input: RegisterRequest): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(input),
  });
}

export function loginAccount(input: LoginRequest): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    auth: false,
    body: JSON.stringify(input),
  });
}

export async function fetchHabits(
  token: string,
  includeInactive = false
): Promise<Habit[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  const data = await apiRequest<{ habits: Habit[] }>(`/habits${query}`, { token });
  return data.habits;
}

export async function fetchHabitLogs(
  token: string,
  from: string,
  to: string
): Promise<HabitLog[]> {
  const params = new URLSearchParams({ from, to });
  const data = await apiRequest<{ logs: HabitLog[] }>(
    `/habits/logs?${params.toString()}`,
    { token }
  );
  return data.logs;
}

export async function createHabitApi(
  token: string,
  input: CreateHabitRequest
): Promise<Habit> {
  const data = await apiRequest<{ habit: Habit }>('/habits', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.habit;
}

export async function updateHabitApi(
  token: string,
  habitId: string,
  input: UpdateHabitRequest
): Promise<Habit> {
  const data = await apiRequest<{ habit: Habit }>(`/habits/${habitId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.habit;
}

export async function deleteHabitApi(token: string, habitId: string): Promise<void> {
  await apiRequest<void>(`/habits/${habitId}`, {
    method: 'DELETE',
    token,
  });
}

export async function toggleHabitLogApi(
  token: string,
  habitId: string,
  dateKey: string,
  completed?: boolean
): Promise<HabitLog> {
  const data = await apiRequest<{ log: HabitLog }>(`/habits/${habitId}/logs/${dateKey}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(completed === undefined ? {} : { completed }),
  });
  return data.log;
}
