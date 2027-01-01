import type {
  CreateDreamBoardItemRequest,
  CreateLifeGoalRequest,
  CreatePersonalNoteRequest,
  DreamBoardItem,
  LifeGoal,
  LifeGoalSubtask,
  PersonalNote,
  PersonalNoteKind,
  QuoteOfTheDay,
  UpdateLifeGoalRequest,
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

export async function fetchLifeGoals(token: string): Promise<LifeGoal[]> {
  const data = await apiRequest<{ goals: LifeGoal[] }>('/personal/life-goals', { token });
  return data.goals;
}

export async function createLifeGoalApi(
  token: string,
  input: CreateLifeGoalRequest
): Promise<LifeGoal> {
  const data = await apiRequest<{ goal: LifeGoal }>('/personal/life-goals', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function updateLifeGoalApi(
  token: string,
  goalId: string,
  input: UpdateLifeGoalRequest
): Promise<LifeGoal> {
  const data = await apiRequest<{ goal: LifeGoal }>(`/personal/life-goals/${goalId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function deleteLifeGoalApi(token: string, goalId: string): Promise<void> {
  await apiRequest<void>(`/personal/life-goals/${goalId}`, {
    method: 'DELETE',
    token,
  });
}

export async function createLifeGoalSubtaskApi(
  token: string,
  goalId: string,
  title: string
): Promise<LifeGoalSubtask> {
  const data = await apiRequest<{ subtask: LifeGoalSubtask }>(
    `/personal/life-goals/${goalId}/subtasks`,
    {
      method: 'POST',
      token,
      body: JSON.stringify({ title }),
    }
  );
  return data.subtask;
}

export async function toggleLifeGoalSubtaskApi(
  token: string,
  subtaskId: string,
  completed: boolean
): Promise<LifeGoalSubtask> {
  const data = await apiRequest<{ subtask: LifeGoalSubtask }>(
    `/personal/life-goals/subtasks/${subtaskId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify({ completed }),
    }
  );
  return data.subtask;
}

export async function deleteLifeGoalSubtaskApi(
  token: string,
  subtaskId: string
): Promise<void> {
  await apiRequest<void>(`/personal/life-goals/subtasks/${subtaskId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchDreamBoard(token: string): Promise<DreamBoardItem[]> {
  const data = await apiRequest<{ items: DreamBoardItem[] }>('/personal/dream-board', {
    token,
  });
  return data.items;
}

export async function createDreamBoardItemApi(
  token: string,
  input: CreateDreamBoardItemRequest
): Promise<DreamBoardItem> {
  const data = await apiRequest<{ item: DreamBoardItem }>('/personal/dream-board', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.item;
}

export async function deleteDreamBoardItemApi(
  token: string,
  itemId: string
): Promise<void> {
  await apiRequest<void>(`/personal/dream-board/${itemId}`, {
    method: 'DELETE',
    token,
  });
}
