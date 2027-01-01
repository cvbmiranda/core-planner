export type PersonalNoteKind =
  'motivation' | 'affirmation' | 'strength' | 'weakness' | 'gratitude';

export interface PersonalNote {
  id: string;
  user_id: string;
  kind: PersonalNoteKind;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CreatePersonalNoteRequest {
  kind: PersonalNoteKind;
  title: string;
  content: string;
}

export interface UpdatePersonalNoteRequest {
  kind?: PersonalNoteKind;
  title?: string;
  content?: string;
}

export interface QuoteOfTheDay {
  date: string;
  title: string;
  text: string;
  source: 'user' | 'fallback';
  kind?: 'motivation' | 'affirmation';
  note_id?: string;
}

export type LifeGoalCategory =
  'pessoal' | 'saude' | 'carreira' | 'estudos' | 'financas' | 'leitura';

export type LifeGoalStatus = 'active' | 'completed' | 'archived';

export interface LifeGoalSubtask {
  id: string;
  goal_id: string;
  user_id: string;
  title: string;
  completed: boolean;
  created_at: string;
}

export interface LifeGoal {
  id: string;
  user_id: string;
  title: string;
  category: LifeGoalCategory;
  target_date: string | null;
  linked_habit_id: string | null;
  linked_habit_title: string | null;
  linked_habit_checkins: number;
  linked_book_id: string | null;
  linked_book_title: string | null;
  linked_book_current_page: number | null;
  linked_book_total_pages: number | null;
  target_count: number;
  status: LifeGoalStatus;
  subtasks: LifeGoalSubtask[];
  progress_pct: number;
  created_at: string;
  updated_at: string;
}

export interface CreateLifeGoalRequest {
  title: string;
  category?: LifeGoalCategory;
  target_date?: string | null;
  linked_habit_id?: string | null;
  linked_book_id?: string | null;
  target_count?: number;
}

export interface UpdateLifeGoalRequest {
  title?: string;
  category?: LifeGoalCategory;
  target_date?: string | null;
  linked_habit_id?: string | null;
  linked_book_id?: string | null;
  target_count?: number;
  status?: LifeGoalStatus;
}

export interface DreamBoardItem {
  id: string;
  user_id: string;
  title: string;
  category: string;
  note: string | null;
  image_url: string | null;
  target_year: number | null;
  created_at: string;
}

export interface CreateDreamBoardItemRequest {
  title: string;
  category?: string;
  note?: string | null;
  image_url?: string | null;
  target_year?: number | null;
}
