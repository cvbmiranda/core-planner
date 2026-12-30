import type {
  BodyMetricLog,
  BodyProfile,
  CreateBodyMetricLogRequest,
  CreateMedicationItemRequest,
  CreateWorkoutLogRequest,
  DailyHealthLog,
  EndFastingSessionRequest,
  FastingSession,
  MedicationItem,
  MedicationLog,
  StartFastingSessionRequest,
  UpdateMedicationItemRequest,
  UpsertBodyProfileRequest,
  UpsertSleepLogRequest,
  UpsertWaterLogRequest,
  UpsertWorkoutScheduleRequest,
  WorkoutLog,
  WorkoutSchedule,
} from '@core-planner/shared-types';
import { apiRequest } from '../../shared/api/http';

export async function fetchWorkouts(token: string): Promise<WorkoutLog[]> {
  const data = await apiRequest<{ workouts: WorkoutLog[] }>('/wellness/workouts', {
    token,
  });
  return data.workouts;
}

export async function createWorkoutApi(
  token: string,
  input: CreateWorkoutLogRequest
): Promise<WorkoutLog> {
  const data = await apiRequest<{ workout: WorkoutLog }>('/wellness/workouts', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.workout;
}

export interface WorkoutImageSearchResult {
  name: string;
  muscle: string | null;
  equipment: string | null;
  image_url: string;
}

export async function searchWorkoutImagesApi(
  token: string,
  query: string
): Promise<WorkoutImageSearchResult[]> {
  const data = await apiRequest<{ results: WorkoutImageSearchResult[] }>(
    `/wellness/workouts/image-search?q=${encodeURIComponent(query.trim())}`,
    { token }
  );
  return data.results;
}

export async function updateWorkoutApi(
  token: string,
  workoutId: string,
  input: {
    exercise?: string;
    sets?: number;
    reps?: number;
    load_kg?: number | null;
    notes?: string | null;
    image_url?: string | null;
  }
): Promise<WorkoutLog> {
  const data = await apiRequest<{ workout: WorkoutLog }>(
    `/wellness/workouts/${workoutId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.workout;
}

export async function deleteWorkoutApi(token: string, workoutId: string): Promise<void> {
  await apiRequest<void>(`/wellness/workouts/${workoutId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchFastingSessions(token: string): Promise<FastingSession[]> {
  const data = await apiRequest<{ sessions: FastingSession[] }>('/wellness/fasting', {
    token,
  });
  return data.sessions;
}

export async function startFastingApi(
  token: string,
  input: StartFastingSessionRequest
): Promise<FastingSession> {
  const data = await apiRequest<{ session: FastingSession }>('/wellness/fasting', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.session;
}

export async function endFastingApi(
  token: string,
  sessionId: string,
  input: EndFastingSessionRequest = {}
): Promise<FastingSession> {
  const data = await apiRequest<{ session: FastingSession }>(
    `/wellness/fasting/${sessionId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.session;
}

export async function deleteFastingApi(token: string, sessionId: string): Promise<void> {
  await apiRequest<void>(`/wellness/fasting/${sessionId}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchWaterLog(
  token: string,
  date: string
): Promise<DailyHealthLog | null> {
  const data = await apiRequest<{ log: DailyHealthLog | null }>(
    `/wellness/water/${encodeURIComponent(date)}`,
    { token }
  );
  return data.log;
}

export async function upsertWaterLogApi(
  token: string,
  date: string,
  input: UpsertWaterLogRequest
): Promise<DailyHealthLog> {
  const data = await apiRequest<{ log: DailyHealthLog }>(
    `/wellness/water/${encodeURIComponent(date)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.log;
}

export async function fetchSleepLogs(
  token: string,
  days = 14
): Promise<DailyHealthLog[]> {
  const query = new URLSearchParams({ days: String(days) }).toString();
  const data = await apiRequest<{ logs: DailyHealthLog[] }>(`/wellness/sleep?${query}`, {
    token,
  });
  return data.logs;
}

export async function upsertSleepLogApi(
  token: string,
  date: string,
  input: UpsertSleepLogRequest
): Promise<DailyHealthLog> {
  const data = await apiRequest<{ log: DailyHealthLog }>(
    `/wellness/sleep/${encodeURIComponent(date)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.log;
}

export async function fetchMedicationsWithLogs(
  token: string,
  date: string
): Promise<{ medications: MedicationItem[]; logs: MedicationLog[] }> {
  const query = new URLSearchParams({ date }).toString();
  return apiRequest<{ medications: MedicationItem[]; logs: MedicationLog[] }>(
    `/wellness/medications?${query}`,
    { token }
  );
}

export async function createMedicationApi(
  token: string,
  input: CreateMedicationItemRequest
): Promise<MedicationItem> {
  const data = await apiRequest<{ medication: MedicationItem }>('/wellness/medications', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.medication;
}

export async function updateMedicationApi(
  token: string,
  medicationId: string,
  input: UpdateMedicationItemRequest
): Promise<MedicationItem> {
  const data = await apiRequest<{ medication: MedicationItem }>(
    `/wellness/medications/${medicationId}`,
    {
      method: 'PATCH',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.medication;
}

export async function deleteMedicationApi(
  token: string,
  medicationId: string
): Promise<void> {
  await apiRequest<void>(`/wellness/medications/${medicationId}`, {
    method: 'DELETE',
    token,
  });
}

export async function upsertMedicationLogApi(
  token: string,
  medicationId: string,
  date: string,
  taken: boolean
): Promise<MedicationLog> {
  const data = await apiRequest<{ log: MedicationLog }>(
    `/wellness/medications/${medicationId}/logs/${encodeURIComponent(date)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify({ taken }),
    }
  );
  return data.log;
}

export async function fetchWorkoutSchedule(token: string): Promise<WorkoutSchedule> {
  const data = await apiRequest<{ schedule: WorkoutSchedule }>(
    '/wellness/workout-schedule',
    { token }
  );
  return data.schedule;
}

export async function upsertWorkoutScheduleApi(
  token: string,
  input: UpsertWorkoutScheduleRequest
): Promise<WorkoutSchedule> {
  const data = await apiRequest<{ schedule: WorkoutSchedule }>(
    '/wellness/workout-schedule',
    {
      method: 'PUT',
      token,
      body: JSON.stringify(input),
    }
  );
  return data.schedule;
}

export async function fetchBodyOverview(
  token: string
): Promise<{ profile: BodyProfile; logs: BodyMetricLog[] }> {
  return apiRequest<{ profile: BodyProfile; logs: BodyMetricLog[] }>('/wellness/body', {
    token,
  });
}

export async function upsertBodyProfileApi(
  token: string,
  input: UpsertBodyProfileRequest
): Promise<BodyProfile> {
  const data = await apiRequest<{ profile: BodyProfile }>('/wellness/body/profile', {
    method: 'PUT',
    token,
    body: JSON.stringify(input),
  });
  return data.profile;
}

export async function createBodyMetricLogApi(
  token: string,
  input: CreateBodyMetricLogRequest
): Promise<BodyMetricLog> {
  const data = await apiRequest<{ log: BodyMetricLog }>('/wellness/body/logs', {
    method: 'POST',
    token,
    body: JSON.stringify(input),
  });
  return data.log;
}

export async function deleteBodyMetricLogApi(
  token: string,
  logId: string
): Promise<void> {
  await apiRequest<void>(`/wellness/body/logs/${logId}`, {
    method: 'DELETE',
    token,
  });
}
