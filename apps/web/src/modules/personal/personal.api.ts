import type {
  CreatePersonalNoteRequest,
  PersonalNote,
  PersonalNoteKind,
  QuoteOfTheDay,
  UpdatePersonalNoteRequest,
} from '@core-planner/shared-types';
import { ApiError } from '../habits/habits.api';

const API_BASE_URL =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:3001';

async function request<T>(
  path: string,
  options: RequestInit & { token: string }
): Promise<T> {
  const { token, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body !== undefined && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  reqHeaders.set('Authorization', `Bearer ${token}`);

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

export async function fetchPersonalNotes(
  token: string,
  kind?: PersonalNoteKind
): Promise<PersonalNote[]> {
  const query = kind ? `?kind=${encodeURIComponent(kind)}` : '';
  const data = await request<{ notes: PersonalNote[] }>(`/personal/notes${query}`, {
    token,
  });
  return data.notes;
}

export async function createPersonalNoteApi(
  token: string,
  input: CreatePersonalNoteRequest
): Promise<PersonalNote> {
  const data = await request<{ note: PersonalNote }>('/personal/notes', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.note;
}

export async function updatePersonalNoteApi(
  token: string,
  noteId: string,
  input: UpdatePersonalNoteRequest
): Promise<PersonalNote> {
  const data = await request<{ note: PersonalNote }>(`/personal/notes/${noteId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.note;
}

export async function deletePersonalNoteApi(
  token: string,
  noteId: string
): Promise<void> {
  await request<void>(`/personal/notes/${noteId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchQuoteOfTheDay(
  token: string,
  dateKey: string
): Promise<QuoteOfTheDay> {
  const params = new URLSearchParams({ date: dateKey });
  const data = await request<{ quote: QuoteOfTheDay }>(
    `/personal/quote-of-the-day?${params.toString()}`,
    { token }
  );
  return data.quote;
}
