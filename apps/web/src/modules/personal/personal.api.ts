import type {
  CreatePersonalNoteRequest,
  PersonalNote,
  PersonalNoteKind,
  QuoteOfTheDay,
  UpdatePersonalNoteRequest,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchPersonalNotes(
  token: string,
  kind?: PersonalNoteKind
): Promise<PersonalNote[]> {
  const query = kind ? `?kind=${encodeURIComponent(kind)}` : '';
  const data = await apiRequest<{ notes: PersonalNote[] }>(`/personal/notes${query}`, {
    token,
  });
  return data.notes;
}

export async function createPersonalNoteApi(
  token: string,
  input: CreatePersonalNoteRequest
): Promise<PersonalNote> {
  const data = await apiRequest<{ note: PersonalNote }>('/personal/notes', {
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
  const data = await apiRequest<{ note: PersonalNote }>(`/personal/notes/${noteId}`, {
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
  await apiRequest<void>(`/personal/notes/${noteId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchQuoteOfTheDay(
  token: string,
  dateKey: string
): Promise<QuoteOfTheDay> {
  const params = new URLSearchParams({ date: dateKey });
  const data = await apiRequest<{ quote: QuoteOfTheDay }>(
    `/personal/quote-of-the-day?${params.toString()}`,
    { token }
  );
  return data.quote;
}
