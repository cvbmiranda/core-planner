import type { MealSlot } from '@core-planner/shared-types';

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextOperators(content: string): string[] {
  const chunks: string[] = [];
  const btRegex = /BT([\s\S]*?)ET/g;
  let btMatch: RegExpExecArray | null;

  while ((btMatch = btRegex.exec(content)) !== null) {
    const block = btMatch[1];
    // Match (text) Tj or [(text) -10 (more)] TJ
    const opRegex = /\(((?:\\.|[^\\()])*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let opMatch: RegExpExecArray | null;
    const lineParts: string[] = [];

    while ((opMatch = opRegex.exec(block)) !== null) {
      if (opMatch[1] !== undefined) {
        lineParts.push(unescapePdfLiteral(opMatch[1]));
      } else if (opMatch[2] !== undefined) {
        const inner = opMatch[2];
        const strRegex = /\(((?:\\.|[^\\()])*)\)/g;
        let strMatch: RegExpExecArray | null;
        while ((strMatch = strRegex.exec(inner)) !== null) {
          lineParts.push(unescapePdfLiteral(strMatch[1]));
        }
      }
    }

    const joined = lineParts.join('').trim();
    if (joined) {
      chunks.push(joined);
    }
  }

  return chunks;
}

async function tryInflateStream(bytes: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') {
    return null;
  }

  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const stream = new Blob([copy]).stream().pipeThrough(ds);
      const buffer = await new Response(stream).arrayBuffer();
      return new TextDecoder('latin1').decode(buffer);
    } catch {
      // Try next deflate format
    }
  }
  return null;
}

/**
 * Extracts readable text from a PDF ArrayBuffer without external dependencies.
 * Supports uncompressed text streams and FlateDecode streams via Web DecompressionStream.
 */
export async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [];

  // 1. Direct uncompressed BT..ET blocks
  collected.push(...extractTextOperators(latin1));

  // 2. FlateDecode compressed streams
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin1)) !== null) {
    const startOffset = match.index + match[0].indexOf('\n') + 1;
    const rawSlice = match[1];
    const endOffset = startOffset + rawSlice.length;
    if (endOffset <= startOffset || endOffset > bytes.length) continue;

    const sliceBytes = bytes.subarray(startOffset, endOffset);
    const inflated = await tryInflateStream(sliceBytes);
    if (inflated) {
      collected.push(...extractTextOperators(inflated));
    }
  }

  const normalized = collected
    .join('\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return normalized;
}

export interface ParsedMealSuggestion {
  id: string;
  selected: boolean;
  day_of_week: number;
  meal_slot: MealSlot;
  title: string;
  notes: string;
}

export interface ParsedWorkoutSuggestion {
  id: string;
  selected: boolean;
  exercise: string;
  sets: number;
  reps: number;
  load_kg: string;
  notes: string;
}

const DAY_PATTERNS: Array<{ regex: RegExp; day: number }> = [
  { regex: /\bdomingo\b/i, day: 0 },
  { regex: /\bsegunda\b/i, day: 1 },
  { regex: /\bter[cç]a\b/i, day: 2 },
  { regex: /\bquarta\b/i, day: 3 },
  { regex: /\bquinta\b/i, day: 4 },
  { regex: /\bsexta\b/i, day: 5 },
  { regex: /\bs[aá]bado\b/i, day: 6 },
];

const SLOT_PATTERNS: Array<{ regex: RegExp; slot: MealSlot }> = [
  { regex: /caf[eé]\s*(da\s*manh[aã])?|desjejum/i, slot: 'breakfast' },
  { regex: /almo[cç]o/i, slot: 'lunch' },
  { regex: /lanche|ceia|pr[eé][-\s]?treino|p[oó]s[-\s]?treino/i, slot: 'snack' },
  { regex: /jantar|janta/i, slot: 'dinner' },
];

export function parseDietSuggestionsFromText(
  text: string,
  defaultDay = 1
): ParsedMealSuggestion[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const results: ParsedMealSuggestion[] = [];
  let currentDay = defaultDay;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const dp of DAY_PATTERNS) {
      if (dp.regex.test(line)) {
        currentDay = dp.day;
        break;
      }
    }

    const matchedSlot = SLOT_PATTERNS.find((sp) => sp.regex.test(line));
    if (matchedSlot) {
      const colonIdx = line.indexOf(':');
      const dashIdx = line.indexOf(' - ');
      let detail = '';
      if (colonIdx !== -1 && colonIdx < line.length - 2) {
        detail = line.slice(colonIdx + 1).trim();
      } else if (dashIdx !== -1 && dashIdx < line.length - 3) {
        detail = line.slice(dashIdx + 3).trim();
      } else if (
        i + 1 < lines.length &&
        !SLOT_PATTERNS.some((sp) => sp.regex.test(lines[i + 1]))
      ) {
        detail = lines[i + 1];
      }

      if (detail) {
        results.push({
          id: `meal-${results.length + 1}`,
          selected: true,
          day_of_week: currentDay,
          meal_slot: matchedSlot.slot,
          title: detail.slice(0, 140),
          notes: '',
        });
      }
    }
  }

  return results.slice(0, 28);
}

export function parseWorkoutSuggestionsFromText(text: string): ParsedWorkoutSuggestion[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const results: ParsedWorkoutSuggestion[] = [];
  const setsRepsRegex = /(\d{1,2})\s*[xX×]\s*(\d{1,3})/;
  const loadRegex = /(\d+(?:[.,]\d+)?)\s*kg\b/i;

  for (const line of lines) {
    const sr = setsRepsRegex.exec(line);
    if (!sr) continue;

    const sets = Math.min(100, Math.max(1, Number(sr[1])));
    const reps = Math.min(1000, Math.max(1, Number(sr[2])));
    const loadMatch = loadRegex.exec(line);
    const loadKg = loadMatch ? loadMatch[1].replace(',', '.') : '';

    const exerciseName = line
      .replace(setsRepsRegex, '')
      .replace(loadRegex, '')
      .replace(/^[-•*\d.)\s]+/, '')
      .replace(/[-–:,\s]+$/, '')
      .trim();

    if (exerciseName.length >= 2) {
      results.push({
        id: `workout-${results.length + 1}`,
        selected: true,
        exercise: exerciseName.slice(0, 120),
        sets,
        reps,
        load_kg: loadKg,
        notes: '',
      });
    }
  }

  return results.slice(0, 30);
}
