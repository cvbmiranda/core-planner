import type {
  CreateLanguageEntryRequest,
  CreateLanguageProfileRequest,
  CreateSpiritualityEntryRequest,
  LanguageEntry,
  LanguageEntryKind,
  LanguageProfile,
  SpiritualityDailyPassage,
  SpiritualityEntry,
  SpiritualitySettings,
  SpiritualityTradition,
  UpdateLanguageProfileRequest,
  UpdateSpiritualitySettingsRequest,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';
import { PASSAGES_BY_TRADITION } from './spirituality-passages.js';

interface LanguageProfileRow {
  id: string;
  user_id: string;
  language_name: string;
  level: string;
  daily_goal_minutes: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

interface LanguageEntryRow {
  id: string;
  user_id: string;
  profile_id: string;
  kind: LanguageEntryKind;
  entry_date: string;
  minutes: number;
  term: string | null;
  translation: string | null;
  notes: string | null;
  created_at: Date;
}

interface SpiritualitySettingsRow {
  user_id: string;
  tradition: SpiritualityTradition;
  focus_theme: string | null;
  preferred_time: string | null;
  updated_at: Date;
}

interface SpiritualityEntryRow {
  id: string;
  user_id: string;
  entry_date: string;
  reference: string;
  passage: string;
  reflection: string | null;
  intention: string | null;
  action_step: string | null;
  created_at: Date;
}

function toLanguageProfile(row: LanguageProfileRow): LanguageProfile {
  return {
    id: row.id,
    user_id: row.user_id,
    language_name: row.language_name,
    level: row.level,
    daily_goal_minutes: Number(row.daily_goal_minutes),
    active: row.active,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function toLanguageEntry(row: LanguageEntryRow): LanguageEntry {
  return {
    id: row.id,
    user_id: row.user_id,
    profile_id: row.profile_id,
    kind: row.kind,
    entry_date: row.entry_date,
    minutes: Number(row.minutes),
    term: row.term,
    translation: row.translation,
    notes: row.notes,
    created_at: row.created_at.toISOString(),
  };
}

function toSpiritualityEntry(row: SpiritualityEntryRow): SpiritualityEntry {
  return {
    id: row.id,
    user_id: row.user_id,
    entry_date: row.entry_date,
    reference: row.reference,
    passage: row.passage,
    reflection: row.reflection,
    intention: row.intention,
    action_step: row.action_step,
    created_at: row.created_at.toISOString(),
  };
}

// Languages
export async function findLanguageProfilesByUser(
  userId: string
): Promise<LanguageProfile[]> {
  const result = await pool.query<LanguageProfileRow>(
    `SELECT id, user_id, language_name, level, daily_goal_minutes, active, created_at, updated_at
     FROM language_profiles
     WHERE user_id = $1
     ORDER BY active DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toLanguageProfile);
}

export async function createLanguageProfileForUser(
  userId: string,
  input: CreateLanguageProfileRequest
): Promise<LanguageProfile> {
  const result = await pool.query<LanguageProfileRow>(
    `INSERT INTO language_profiles (user_id, language_name, level, daily_goal_minutes)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, language_name, level, daily_goal_minutes, active, created_at, updated_at`,
    [
      userId,
      input.language_name.trim(),
      input.level?.trim() || 'A1',
      input.daily_goal_minutes ?? 20,
    ]
  );
  return toLanguageProfile(result.rows[0]);
}

export async function deleteLanguageProfileForUser(
  profileId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM language_profiles WHERE id = $1 AND user_id = $2 RETURNING id`,
    [profileId, userId]
  );
  return result.rowCount === 1;
}

export async function updateLanguageProfileForUser(
  profileId: string,
  userId: string,
  input: UpdateLanguageProfileRequest
): Promise<LanguageProfile | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.language_name !== undefined) {
    values.push(input.language_name.trim());
    sets.push(`language_name = $${values.length}`);
  }
  if (input.level !== undefined) {
    values.push(input.level.trim());
    sets.push(`level = $${values.length}`);
  }
  if (input.daily_goal_minutes !== undefined) {
    values.push(input.daily_goal_minutes);
    sets.push(`daily_goal_minutes = $${values.length}`);
  }

  if (sets.length === 0) {
    const existing = await pool.query<LanguageProfileRow>(
      `SELECT id, user_id, language_name, level, daily_goal_minutes, active, created_at, updated_at
       FROM language_profiles
       WHERE id = $1 AND user_id = $2`,
      [profileId, userId]
    );
    return existing.rows[0] ? toLanguageProfile(existing.rows[0]) : null;
  }

  sets.push('updated_at = NOW()');
  values.push(profileId, userId);

  const result = await pool.query<LanguageProfileRow>(
    `UPDATE language_profiles
     SET ${sets.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, language_name, level, daily_goal_minutes, active, created_at, updated_at`,
    values
  );
  return result.rows[0] ? toLanguageProfile(result.rows[0]) : null;
}

export async function findLanguageEntriesByUser(
  userId: string,
  profileId?: string
): Promise<LanguageEntry[]> {
  if (profileId) {
    const result = await pool.query<LanguageEntryRow>(
      `SELECT id, user_id, profile_id, kind,
              TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
              minutes, term, translation, notes, created_at
       FROM language_entries
       WHERE user_id = $1 AND profile_id = $2
       ORDER BY entry_date DESC, created_at DESC`,
      [userId, profileId]
    );
    return result.rows.map(toLanguageEntry);
  }

  const result = await pool.query<LanguageEntryRow>(
    `SELECT id, user_id, profile_id, kind,
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
            minutes, term, translation, notes, created_at
     FROM language_entries
     WHERE user_id = $1
     ORDER BY entry_date DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toLanguageEntry);
}

export async function createLanguageEntryForUser(
  userId: string,
  input: CreateLanguageEntryRequest
): Promise<LanguageEntry | null> {
  const owned = await pool.query<{ id: string }>(
    `SELECT id FROM language_profiles WHERE id = $1 AND user_id = $2`,
    [input.profile_id, userId]
  );
  if (!owned.rows[0]) return null;

  const result = await pool.query<LanguageEntryRow>(
    `INSERT INTO language_entries (user_id, profile_id, kind, entry_date, minutes, term, translation, notes)
     VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8)
     RETURNING id, user_id, profile_id, kind,
               TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
               minutes, term, translation, notes, created_at`,
    [
      userId,
      input.profile_id,
      input.kind,
      input.entry_date,
      input.minutes ?? 0,
      input.term ? input.term.trim() || null : null,
      input.translation ? input.translation.trim() || null : null,
      input.notes ? input.notes.trim() || null : null,
    ]
  );
  return toLanguageEntry(result.rows[0]);
}

export async function deleteLanguageEntryForUser(
  entryId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM language_entries WHERE id = $1 AND user_id = $2 RETURNING id`,
    [entryId, userId]
  );
  return result.rowCount === 1;
}

// Spirituality
export async function getSpiritualitySettingsForUser(
  userId: string
): Promise<SpiritualitySettings> {
  const result = await pool.query<SpiritualitySettingsRow>(
    `SELECT user_id, tradition, focus_theme, preferred_time, updated_at
     FROM spirituality_settings
     WHERE user_id = $1`,
    [userId]
  );
  if (!result.rows[0]) {
    return {
      tradition: 'universal',
      configured: false,
      focus_theme: null,
      preferred_time: null,
      updated_at: new Date(0).toISOString(),
    };
  }
  return {
    tradition: result.rows[0].tradition,
    configured: true,
    focus_theme: result.rows[0].focus_theme,
    preferred_time: result.rows[0].preferred_time,
    updated_at: result.rows[0].updated_at.toISOString(),
  };
}

export async function upsertSpiritualitySettingsForUser(
  userId: string,
  input: UpdateSpiritualitySettingsRequest
): Promise<SpiritualitySettings> {
  const result = await pool.query<SpiritualitySettingsRow>(
    `INSERT INTO spirituality_settings (user_id, tradition, focus_theme, preferred_time)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id)
     DO UPDATE SET tradition = EXCLUDED.tradition,
                   focus_theme = EXCLUDED.focus_theme,
                   preferred_time = EXCLUDED.preferred_time,
                   updated_at = NOW()
     RETURNING user_id, tradition, focus_theme, preferred_time, updated_at`,
    [
      userId,
      input.tradition,
      input.focus_theme ? input.focus_theme.trim() || null : null,
      input.preferred_time ? input.preferred_time.trim() || null : null,
    ]
  );
  return {
    tradition: result.rows[0].tradition,
    configured: true,
    focus_theme: result.rows[0].focus_theme,
    preferred_time: result.rows[0].preferred_time,
    updated_at: result.rows[0].updated_at.toISOString(),
  };
}

export function getDailyPassageForDate(
  date: string,
  tradition: SpiritualityTradition
): SpiritualityDailyPassage {
  const list = PASSAGES_BY_TRADITION[tradition] ?? PASSAGES_BY_TRADITION.universal;
  const [y, m, d] = date.split('-').map(Number);
  const dayNumber =
    Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)
      ? Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
      : 0;
  const index = ((dayNumber % list.length) + list.length) % list.length;
  const chosen = list[index];
  return {
    date,
    tradition,
    reference: chosen.reference,
    passage: chosen.passage,
    prompt: chosen.prompt,
  };
}

export async function findSpiritualityEntriesByUser(
  userId: string
): Promise<SpiritualityEntry[]> {
  const result = await pool.query<SpiritualityEntryRow>(
    `SELECT id, user_id,
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
            reference, passage, reflection, intention, action_step, created_at
     FROM spirituality_entries
     WHERE user_id = $1
     ORDER BY entry_date DESC, created_at DESC`,
    [userId]
  );
  return result.rows.map(toSpiritualityEntry);
}

export async function createSpiritualityEntryForUser(
  userId: string,
  input: CreateSpiritualityEntryRequest
): Promise<SpiritualityEntry> {
  const result = await pool.query<SpiritualityEntryRow>(
    `INSERT INTO spirituality_entries (
       user_id, entry_date, reference, passage, reflection, intention, action_step
     )
     VALUES ($1, $2::date, $3, $4, $5, $6, $7)
     RETURNING id, user_id,
               TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
               reference, passage, reflection, intention, action_step, created_at`,
    [
      userId,
      input.entry_date,
      input.reference.trim(),
      input.passage.trim(),
      input.reflection ? input.reflection.trim() || null : null,
      input.intention ? input.intention.trim() || null : null,
      input.action_step ? input.action_step.trim() || null : null,
    ]
  );
  return toSpiritualityEntry(result.rows[0]);
}

export async function deleteSpiritualityEntryForUser(
  entryId: string,
  userId: string
): Promise<boolean> {
  const result = await pool.query<{ id: string }>(
    `DELETE FROM spirituality_entries WHERE id = $1 AND user_id = $2 RETURNING id`,
    [entryId, userId]
  );
  return result.rowCount === 1;
}
