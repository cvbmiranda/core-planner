import type {
  CreateFocusSessionRequest,
  CreateStudyGoalRequest,
  CreateUrgentTaskRequest,
  DailyCheckin,
  FocusSession,
  StudyGoal,
  UpdateStudyGoalRequest,
  UpdateUrgentTaskRequest,
  UpsertDailyCheckinRequest,
  UrgentTask,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchFocusSessions(
  token: string,
  date?: string
): Promise<FocusSession[]> {
  const query = date ? `?${new URLSearchParams({ date }).toString()}` : '';
  const data = await apiRequest<{ sessions: FocusSession[] }>(`/focus/sessions${query}`, {
    token,
  });
  return data.sessions;
}

export async function createFocusSessionApi(
  token: string,
  input: CreateFocusSessionRequest
): Promise<FocusSession> {
  const data = await apiRequest<{ session: FocusSession }>('/focus/sessions', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.session;
}

export async function fetchUrgentTasks(token: string): Promise<UrgentTask[]> {
  const data = await apiRequest<{ urgencies: UrgentTask[] }>('/focus/urgencies', {
    token,
  });
  return data.urgencies;
}

export async function createUrgentTaskApi(
  token: string,
  input: CreateUrgentTaskRequest
): Promise<UrgentTask> {
  const data = await apiRequest<{ urgency: UrgentTask }>('/focus/urgencies', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.urgency;
}

export async function updateUrgentTaskApi(
  token: string,
  taskId: string,
  input: UpdateUrgentTaskRequest
): Promise<UrgentTask> {
  const data = await apiRequest<{ urgency: UrgentTask }>(`/focus/urgencies/${taskId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.urgency;
}

export async function deleteUrgentTaskApi(token: string, taskId: string): Promise<void> {
  await apiRequest<void>(`/focus/urgencies/${taskId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchDailyCheckins(
  token: string,
  from: string,
  to: string
): Promise<DailyCheckin[]> {
  const params = new URLSearchParams({ from, to });
  const data = await apiRequest<{ checkins: DailyCheckin[] }>(
    `/focus/checkins?${params.toString()}`,
    { token }
  );
  return data.checkins;
}

export async function fetchDailyCheckin(
  token: string,
  date: string
): Promise<DailyCheckin | null> {
  const data = await apiRequest<{ checkin: DailyCheckin | null }>(
    `/focus/checkins/${encodeURIComponent(date)}`,
    { token }
  );
  return data.checkin;
}

export async function upsertDailyCheckinApi(
  token: string,
  date: string,
  input: UpsertDailyCheckinRequest
): Promise<DailyCheckin> {
  const data = await apiRequest<{ checkin: DailyCheckin }>(
    `/focus/checkins/${encodeURIComponent(date)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.checkin;
}

export async function fetchStudyGoals(token: string): Promise<StudyGoal[]> {
  const data = await apiRequest<{ goals: StudyGoal[] }>('/focus/study-goals', {
    token,
  });
  return data.goals;
}

export async function createStudyGoalApi(
  token: string,
  input: CreateStudyGoalRequest
): Promise<StudyGoal> {
  const data = await apiRequest<{ goal: StudyGoal }>('/focus/study-goals', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function updateStudyGoalApi(
  token: string,
  goalId: string,
  input: UpdateStudyGoalRequest
): Promise<StudyGoal> {
  const data = await apiRequest<{ goal: StudyGoal }>(`/focus/study-goals/${goalId}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
  return data.goal;
}

export async function deleteStudyGoalApi(token: string, goalId: string): Promise<void> {
  await apiRequest<void>(`/focus/study-goals/${goalId}`, {
    method: 'DELETE',
    token,
  });
}
