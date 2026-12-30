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
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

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
  updated_at: Date;
}

interface SpiritualityEntryRow {
  id: string;
  user_id: string;
  entry_date: string;
  reference: string;
  passage: string;
  reflection: string | null;
  created_at: Date;
}

const PASSAGES_BY_TRADITION: Record<
  SpiritualityTradition,
  Array<{ reference: string; passage: string }>
> = {
  christian: [
    {
      reference: 'Provérbios 16:3',
      passage:
        'Consagre ao Senhor tudo o que você faz, e os seus planos serão bem-sucedidos.',
    },
    {
      reference: 'Filipenses 4:13',
      passage: 'Tudo posso naquele que me fortalece.',
    },
    {
      reference: 'Salmos 23:1',
      passage: 'O Senhor é o meu pastor; de nada terei falta.',
    },
  ],
  islamic: [
    {
      reference: 'Alcorão 94:5-6',
      passage: 'Em verdade, com a dificuldade vem a facilidade.',
    },
    {
      reference: 'Alcorão 2:286',
      passage: 'Deus não impõe a nenhuma alma carga superior às suas forças.',
    },
  ],
  jewish: [
    {
      reference: 'Pirkei Avot 2:16',
      passage:
        'Não cabe a você concluir toda a obra, mas tampouco é livre para desistir dela.',
    },
    {
      reference: 'Salmos 118:24',
      passage: 'Este é o dia que o Senhor fez; alegremo-nos e regozijemo-nos nele.',
    },
  ],
  buddhist: [
    {
      reference: 'Dhammapada 1',
      passage:
        'A mente precede todas as ações; quando agimos com clareza, a paz nos acompanha.',
    },
    {
      reference: 'Dhammapada 183',
      passage:
        'Evitar o mal, cultivar o bem e purificar a própria mente é o caminho da serenidade.',
    },
  ],
  spiritist: [
    {
      reference: 'O Evangelho Segundo o Espiritismo',
      passage:
        'Fora da caridade não há salvação; a benevolência diária transforma o caminho.',
    },
    {
      reference: 'O Livro dos Espíritos',
      passage:
        'O trabalho útil e o esforço constante são instrumentos de progresso moral.',
    },
  ],
  stoic: [
    {
      reference: 'Marco Aurélio — Meditações',
      passage:
        'Você tem poder sobre sua mente, não sobre eventos externos. Perceba isso e encontrará força.',
    },
    {
      reference: 'Sêneca — Cartas a Lucílio',
      passage: 'Não é que temos pouco tempo, mas sim que desperdiçamos muito dele.',
    },
  ],
  universal: [
    {
      reference: 'Reflexão diária',
      passage:
        'Pequenos passos conscientes repetidos todos os dias constroem uma vida serena e consistente.',
    },
    {
      reference: 'Reflexão diária',
      passage: 'A gratidão pelo presente abre espaço para decisões mais calmas e sábias.',
    },
  ],
};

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
    `SELECT user_id, tradition, updated_at FROM spirituality_settings WHERE user_id = $1`,
    [userId]
  );
  if (!result.rows[0]) {
    return {
      tradition: 'universal',
      updated_at: new Date().toISOString(),
    };
  }
  return {
    tradition: result.rows[0].tradition,
    updated_at: result.rows[0].updated_at.toISOString(),
  };
}

export async function upsertSpiritualitySettingsForUser(
  userId: string,
  tradition: SpiritualityTradition
): Promise<SpiritualitySettings> {
  const result = await pool.query<SpiritualitySettingsRow>(
    `INSERT INTO spirituality_settings (user_id, tradition)
     VALUES ($1, $2)
     ON CONFLICT (user_id)
     DO UPDATE SET tradition = EXCLUDED.tradition, updated_at = NOW()
     RETURNING user_id, tradition, updated_at`,
    [userId, tradition]
  );
  return {
    tradition: result.rows[0].tradition,
    updated_at: result.rows[0].updated_at.toISOString(),
  };
}

export function getDailyPassageForDate(
  date: string,
  tradition: SpiritualityTradition
): SpiritualityDailyPassage {
  const list = PASSAGES_BY_TRADITION[tradition] ?? PASSAGES_BY_TRADITION.universal;
  let hash = 0;
  for (let i = 0; i < date.length; i += 1) {
    hash = (hash * 31 + date.charCodeAt(i)) >>> 0;
  }
  const chosen = list[hash % list.length];
  return {
    date,
    tradition,
    reference: chosen.reference,
    passage: chosen.passage,
  };
}

export async function findSpiritualityEntriesByUser(
  userId: string
): Promise<SpiritualityEntry[]> {
  const result = await pool.query<SpiritualityEntryRow>(
    `SELECT id, user_id,
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
            reference, passage, reflection, created_at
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
    `INSERT INTO spirituality_entries (user_id, entry_date, reference, passage, reflection)
     VALUES ($1, $2::date, $3, $4, $5)
     RETURNING id, user_id,
               TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
               reference, passage, reflection, created_at`,
    [
      userId,
      input.entry_date,
      input.reference.trim(),
      input.passage.trim(),
      input.reflection ? input.reflection.trim() || null : null,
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
