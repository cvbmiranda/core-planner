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
