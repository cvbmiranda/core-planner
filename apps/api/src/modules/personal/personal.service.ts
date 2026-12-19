import type {
  CreatePersonalNoteRequest,
  PersonalNote,
  PersonalNoteKind,
  QuoteOfTheDay,
  UpdatePersonalNoteRequest,
} from '@core-planner/shared-types';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createPersonalNoteForUser,
  deletePersonalNoteForUser,
  findPersonalNotesByUser,
  findQuoteCandidatesByUser,
  updatePersonalNoteForUser,
} from './personal.repository.js';

export class PersonalError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'PersonalError';
  }
}

const FALLBACK_QUOTES: readonly { title: string; text: string }[] = [
  {
    title: 'Consistência diária',
    text: 'Pequenos passos feitos todos os dias constroem resultados extraordinários.',
  },
  {
    title: 'Foco no essencial',
    text: 'Disciplina é escolher entre o que você quer agora e o que você mais quer na vida.',
  },
  {
    title: 'Progresso contínuo',
    text: 'Feito com constância supera perfeito deixado para depois.',
  },
  {
    title: 'Clareza de propósito',
    text: 'Quem sabe por que faz encontra forças para sustentar o como.',
  },
  {
    title: 'Autodomínio',
    text: 'Cada hábito positivo é um voto na pessoa que você está se tornando.',
  },
  {
    title: 'Presença',
    text: 'Faça o melhor possível hoje com o tempo e a energia que você tem.',
  },
  {
    title: 'Resiliência',
    text: 'Um dia difícil não anula semanas de esforço; retome no passo seguinte.',
  },
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function deterministicDateIndex(dateStr: string, length: number): number {
  let hash = 2166136261;
  for (let i = 0; i < dateStr.length; i += 1) {
    hash ^= dateStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % length;
}

export async function listPersonalNotes(
  userId: string,
  kind?: PersonalNoteKind
): Promise<PersonalNote[]> {
  return findPersonalNotesByUser(userId, kind);
}

export async function createPersonalNote(
  userId: string,
  input: CreatePersonalNoteRequest
): Promise<PersonalNote> {
  return createPersonalNoteForUser(userId, {
    kind: input.kind,
    title: input.title.trim(),
    content: input.content.trim(),
  });
}

export async function updatePersonalNote(
  noteId: string,
  userId: string,
  input: UpdatePersonalNoteRequest
): Promise<PersonalNote> {
  const normalized: UpdatePersonalNoteRequest = {};
  if (input.kind !== undefined) {
    normalized.kind = input.kind;
  }
  if (input.title !== undefined) {
    normalized.title = input.title.trim();
  }
  if (input.content !== undefined) {
    normalized.content = input.content.trim();
  }

  const updated = await updatePersonalNoteForUser(noteId, userId, normalized);
  if (!updated) {
    throw new PersonalError(404, 'Personal note not found.');
  }

  return updated;
}

export async function deletePersonalNote(
  noteId: string,
  userId: string
): Promise<void> {
  const deleted = await deletePersonalNoteForUser(noteId, userId);
  if (!deleted) {
    throw new PersonalError(404, 'Personal note not found.');
  }
}

export async function getQuoteOfTheDay(
  userId: string,
  dateParam?: string
): Promise<QuoteOfTheDay> {
  const dateStr = dateParam?.trim() || getTodayDateString();
  if (!isValidCalendarDate(dateStr)) {
    throw new PersonalError(
      400,
      'Invalid "date" parameter. Expected a valid YYYY-MM-DD calendar date.'
    );
  }

  const candidates = await findQuoteCandidatesByUser(userId);
  if (candidates.length > 0) {
    const picked = candidates[deterministicDateIndex(dateStr, candidates.length)];
    return {
      date: dateStr,
      title: picked.title,
      text: picked.content,
      source: 'user',
      kind: picked.kind as 'motivation' | 'affirmation',
      note_id: picked.id,
    };
  }

  const fallback = FALLBACK_QUOTES[deterministicDateIndex(dateStr, FALLBACK_QUOTES.length)];
  return {
    date: dateStr,
    title: fallback.title,
    text: fallback.text,
    source: 'fallback',
  };
}
