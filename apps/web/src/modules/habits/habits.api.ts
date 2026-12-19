import type {
  AuthResponse,
  CreateHabitRequest,
  Habit,
  HabitLog,
  LoginRequest,
  RegisterRequest,
  UpdateHabitRequest,
} from '@core-planner/shared-types';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    reqHeaders.set('Authorization', `Bearer ${token}`);
  }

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

export function registerAccount(input: RegisterRequest): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function loginAccount(input: LoginRequest): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchHabits(
  token: string,
  includeInactive = false
): Promise<Habit[]> {
  const query = includeInactive ? '?includeInactive=true' : '';
  const data = await request<{ habits: Habit[] }>(`/habits${query}`, { token });
  return data.habits;
}

export async function fetchHabitLogs(
  token: string,
  from: string,
  to: string
): Promise<HabitLog[]> {
  const params = new URLSearchParams({ from, to });
  const data = await request<{ logs: HabitLog[] }>(`/habits/logs?${params.toString()}`, {
    token,
  });
  return data.logs;
}

export async function createHabitApi(
  token: string,
  input: CreateHabitRequest
): Promise<Habit> {
  const data = await request<{ habit: Habit }>('/habits', {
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
  const data = await request<{ habit: Habit }>(`/habits/${habitId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.habit;
}

export async function deleteHabitApi(token: string, habitId: string): Promise<void> {
  await request<void>(`/habits/${habitId}`, {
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
  const data = await request<{ log: HabitLog }>(`/habits/${habitId}/logs/${dateKey}`, {
    method: 'PUT',
    token,
    body: JSON.stringify(completed === undefined ? {} : { completed }),
  });
  return data.log;
}
