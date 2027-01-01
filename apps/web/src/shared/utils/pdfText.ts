import type { MealSlot } from '@core-planner/shared-types';

/**
 * Extracts readable text from a PDF ArrayBuffer locally in the browser using Mozilla pdfjs-dist.
 * Preserves table rows by grouping text items with similar Y coordinates.
 */
export async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  if (!buffer || buffer.byteLength < 5) {
    throw new Error('Arquivo PDF vazio ou corrompido.');
  }
  const headerBytes = new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength));
  const headerText = new TextDecoder('ascii', { fatal: false }).decode(headerBytes);
  if (!headerText.includes('%PDF-')) {
    throw new Error('Arquivo inválido: cabeçalho PDF não encontrado.');
  }

  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();

      const lines: Array<{ y: number; parts: Array<{ x: number; text: string }> }> = [];

      for (const rawItem of content.items) {
        if (!('str' in rawItem)) continue;
        const text = rawItem.str.replace(/\s+/g, ' ').trim();
        if (!text) continue;

        const transform = rawItem.transform as number[];
        const x = Number(transform[4] ?? 0);
        const y = Number(transform[5] ?? 0);

        const existingLine = lines.find((line) => Math.abs(line.y - y) <= 3.5);
        if (existingLine) {
          existingLine.parts.push({ x, text });
        } else {
          lines.push({ y, parts: [{ x, text }] });
        }
      }

      // Sort top-to-bottom (higher Y first in PDF coordinates) and left-to-right
      lines.sort((a, b) => b.y - a.y);
      const renderedLines = lines
        .map((line) => {
          line.parts.sort((a, b) => a.x - b.x);
          return line.parts
            .map((p) => p.text)
            .join(' ')
            .trim();
        })
        .filter(Boolean);

      if (renderedLines.length > 0) {
        pageTexts.push(renderedLines.join('\n'));
      }
    }
  } finally {
    await loadingTask.destroy();
  }

  return pageTexts
    .join('\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
  { regex: /\bsegunda(?:-feira)?\b/i, day: 1 },
  { regex: /\bter[cç]a(?:-feira)?\b/i, day: 2 },
  { regex: /\bquarta(?:-feira)?\b/i, day: 3 },
  { regex: /\bquinta(?:-feira)?\b/i, day: 4 },
  { regex: /\bsexta(?:-feira)?\b/i, day: 5 },
  { regex: /\bs[aá]bado\b/i, day: 6 },
];

const NOISE_LINE_PATTERNS: RegExp[] = [
  /^p[aá]gina\s+\d+\s*\/\s*\d+/i,
  /\bcrn\d*[-\s]?\d+/i,
  /^\(?\d{2}\)?\s*\d{4,5}[-\s]?\d{4}$/,
  /^nutricionista$/i,
  /^prescri[cç][aã]o\s+alimentar$/i,
  /^planejamento\s+alimentar$/i,
  /^plano\s+alimentar$/i,
  /^dra?\.?\s+[A-ZÀ-Ý]/,
  /^paciente\b/i,
  /^prescrito\s+em\b/i,
];

const STOP_SECTION_REGEX =
  /^(orienta[cç][oõ]es|recomenda[cç][oõ]es|suplementa[cç][aã]o|leia\s+com\s+aten[cç][aã]o)\b/i;

function isNoiseLine(line: string): boolean {
  if (line.length < 2) return true;
  if (NOISE_LINE_PATTERNS.some((re) => re.test(line))) return true;
  return false;
}

function detectMealHeaderSlots(line: string): {
  slots: MealSlot[];
  inlineDetail: string;
  labelPrefix: string;
} | null {
  // Ignore long sentences mentioning meals inside observations/instructions
  if (line.length > 90 && !line.includes(':')) return null;
  if (/^[-•*]/.test(line)) return null;

  // Combined "Almoço / Jantar (1)"
  const combinedMatch =
    /^almo[cç]o\s*[/e]\s*jantar(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i.exec(line);
  if (combinedMatch) {
    return {
      slots: ['lunch', 'dinner'],
      inlineDetail: combinedMatch[2]?.trim() ?? '',
      labelPrefix: combinedMatch[1] ? `Opção ${combinedMatch[1]}` : '',
    };
  }

  const slotMatchers: Array<{ regex: RegExp; slot: MealSlot; prefix?: string }> = [
    {
      regex:
        /^(?:caf[eé]\s*(?:da\s*manh[aã])?|desjejum)(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i,
      slot: 'breakfast',
    },
    {
      regex: /^almo[cç]o(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i,
      slot: 'lunch',
    },
    {
      regex: /^jantar(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i,
      slot: 'dinner',
    },
    {
      regex:
        /^(?:lanche(?:\s+da\s+(?:manh[aã]|tarde))?|ceia)(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i,
      slot: 'snack',
    },
    {
      regex:
        /^(pr[eé][-\s]?treino|p[oó]s[-\s]?treino)(?:\s*\((\d+)\))?\s*[:\-–]?\s*(.*)$/i,
      slot: 'snack',
      prefix: 'Pré/Pós-treino',
    },
  ];

  for (const matcher of slotMatchers) {
    const match = matcher.regex.exec(line);
    if (!match) continue;
    if (matcher.prefix) {
      return {
        slots: [matcher.slot],
        inlineDetail: match[3]?.trim() ?? '',
        labelPrefix: match[1]?.trim() ?? matcher.prefix,
      };
    }
    return {
      slots: [matcher.slot],
      inlineDetail: match[2]?.trim() ?? '',
      labelPrefix: match[1] ? `Opção ${match[1]}` : '',
    };
  }

  return null;
}

function summarizeFoodLine(line: string): string {
  // Shortens verbose units like "3 Unidade(s) média(s) (144g)" -> "3 un (144g)"
  return line
    .replace(/\s+Unidade\(s\)(?:\s+(?:m[eé]dia|grande|pequena)\(s\))?/gi, ' un')
    .replace(/\s+Fatia\(s\)(?:\s+(?:m[eé]dia|grande|pequena)\(s\))?/gi, ' fatias')
    .replace(/\s+Colher\(es\)\s+de\s+sopa(?:\s+rasa\(s\))?/gi, ' col. sopa')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseDietSuggestionsFromText(
  text: string,
  defaultDay = 1
): ParsedMealSuggestion[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 2);

  const hasExplicitWeekdays = lines.some((l) =>
    DAY_PATTERNS.some((dp) => dp.regex.test(l))
  );

  interface RawMealBlock {
    day: number | null;
    slots: MealSlot[];
    labelPrefix: string;
    foodLines: string[];
    noteLines: string[];
  }

  const blocks: RawMealBlock[] = [];
  let currentDay: number | null = hasExplicitWeekdays ? defaultDay : null;
  let currentBlock: RawMealBlock | null = null;
  let inNotesSubSection = false;
  let inGlobalStopSection = false;

  const flushBlock = () => {
    if (currentBlock && currentBlock.foodLines.length > 0) {
      blocks.push(currentBlock);
    }
    currentBlock = null;
    inNotesSubSection = false;
  };

  for (const line of lines) {
    if (isNoiseLine(line)) continue;

    // Detect nutritionist header name on top-right of every page (2-3 capitalized words alone)
    if (
      !currentBlock &&
      /^[A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+){1,3}$/.test(line) &&
      !DAY_PATTERNS.some((dp) => dp.regex.test(line))
    ) {
      continue;
    }

    if (STOP_SECTION_REGEX.test(line)) {
      flushBlock();
      inGlobalStopSection = true;
      continue;
    }

    // Weekday line
    const matchedDay = DAY_PATTERNS.find((dp) => dp.regex.test(line));
    if (matchedDay && line.length <= 40) {
      flushBlock();
      inGlobalStopSection = false;
      currentDay = matchedDay.day;
      continue;
    }

    // Meal header line
    const header = detectMealHeaderSlots(line);
    if (header) {
      flushBlock();
      inGlobalStopSection = false;
      currentBlock = {
        day: currentDay,
        slots: header.slots,
        labelPrefix: header.labelPrefix,
        foodLines: header.inlineDetail ? [header.inlineDetail] : [],
        noteLines: [],
      };
      continue;
    }

    if (inGlobalStopSection || !currentBlock) continue;

    // Substitutions / Observations belong to notes, not main food title
    if (
      /^(?:[•\-*]\s*)?op[cç][oõ]es\s+de\s+substitui[cç][aã]o/i.test(line) ||
      /^observa[cç][oõ]es\s*:?/i.test(line)
    ) {
      inNotesSubSection = true;
      currentBlock.noteLines.push(line.replace(/^[•\-*]\s*/, ''));
      continue;
    }

    if (inNotesSubSection) {
      currentBlock.noteLines.push(line);
    } else {
      currentBlock.foodLines.push(line);
    }
  }

  flushBlock();

  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const results: ParsedMealSuggestion[] = [];

  const formatBlockContent = (block: RawMealBlock) => {
    const summarizedFoods = block.foodLines.map(summarizeFoodLine);
    const shortTitle = summarizedFoods.join(' + ');
    const prefix =
      block.labelPrefix && !block.labelPrefix.startsWith('Opção')
        ? `${block.labelPrefix}: `
        : '';
    const title = `${prefix}${shortTitle}`.slice(0, 140);

    const fullDetails = [
      block.foodLines.join(' | '),
      block.noteLines.length > 0 ? block.noteLines.join(' ') : '',
    ]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 400);

    return { title, notes: fullDetails };
  };

  if (hasExplicitWeekdays) {
    for (const block of blocks) {
      const { title, notes } = formatBlockContent(block);
      for (const slot of block.slots) {
        results.push({
          id: `meal-${results.length + 1}`,
          selected: true,
          day_of_week: block.day ?? defaultDay,
          meal_slot: slot,
          title,
          notes,
        });
      }
    }
    return results.slice(0, 28);
  }

  // Option-based plan (no weekdays): distribute & rotate cleanly across all 7 days
  // without overwriting earlier options (e.g. Lanche 1 on Monday).
  const optionsBySlot: Record<MealSlot, RawMealBlock[]> = {
    breakfast: [],
    lunch: [],
    snack: [],
    dinner: [],
  };

  for (const block of blocks) {
    for (const slot of block.slots) {
      optionsBySlot[slot].push(block);
    }
  }

  const slotOrder: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner'];
  for (const slot of slotOrder) {
    const options = optionsBySlot[slot];
    if (options.length === 0) continue;

    // Offset dinner by +1 so lunch and dinner on the same day get different options
    const offset = slot === 'dinner' && options.length > 1 ? 1 : 0;

    for (let dayPos = 0; dayPos < WEEK_ORDER.length; dayPos += 1) {
      const chosen = options[(dayPos + offset) % options.length];
      const { title, notes } = formatBlockContent(chosen);
      results.push({
        id: `meal-${results.length + 1}`,
        selected: true,
        day_of_week: WEEK_ORDER[dayPos],
        meal_slot: slot,
        title,
        notes,
      });
    }
  }

  return results.slice(0, 28);
}

const WORKOUT_STOP_REGEX =
  /^(progress[aã]o\s+e\s+ajustes|aviso|observa[cç][oõ]es\s+gerais)\b/i;

const WORKOUT_TABLE_HEADER_REGEX = /^exerc[ií]cio\b.*\bs[eé]ries\b/i;

const WORKOUT_GROUP_HEADER_REGEX =
  /^(?:dia\s+\d+\s*[—–\-:]\s*.+|treino\s+[a-z0-9]+(?:\s*[—–\-:]\s*.+)?)$/i;

export function parseWorkoutSuggestionsFromText(text: string): ParsedWorkoutSuggestion[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const results: ParsedWorkoutSuggestion[] = [];
  const setsRepsRegex = /(\d{1,2})\s*[xX×]\s*(\d{1,3})/;
  const loadRegex = /(\d+(?:[.,]\d+)?)\s*kg\b/i;
  // Table row: "Supino máquina ou halteres 3 8–12 90–120 s Peito; controle a descida."
  // or "Prancha 3 20–40 s 45–60 s Mantenha o tronco alinhado."
  // or "Dead bug 2 8–10/lado 45–60 s Mantenha a lombar estável."
  const tableRowRegex =
    /^([A-Za-zÀ-ÖØ-öø-ÿ][^\d]{1,80}?)\s+(\d{1,2})\s+(\d{1,3}(?:\s*[–-]\s*\d{1,3})?(?:\s*(?:s|seg|min|\/lado))?)\s+(\d{1,3}(?:\s*[–-]\s*\d{1,3})?\s*(?:s|seg|min))(?:\s+(.*))?$/i;

  let currentGroup = '';
  let inStopSection = false;

  for (const line of lines) {
    if (WORKOUT_STOP_REGEX.test(line)) {
      inStopSection = true;
      continue;
    }

    if (WORKOUT_GROUP_HEADER_REGEX.test(line)) {
      currentGroup = line.replace(/\s+/g, ' ').trim();
      inStopSection = false;
      continue;
    }

    if (inStopSection || WORKOUT_TABLE_HEADER_REGEX.test(line)) {
      continue;
    }

    // 1) Formato "Agachamento 4x10 60kg"
    const sr = setsRepsRegex.exec(line);
    if (sr) {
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
          notes: currentGroup ? `[${currentGroup}]` : '',
        });
      }
      continue;
    }

    // 2) Formato tabela: "Exercício | Séries | Repetições | Descanso | Observação"
    const tableMatch = tableRowRegex.exec(line);
    if (tableMatch) {
      const exerciseName = tableMatch[1].replace(/^[-•*\d.)\s]+/, '').trim();
      const sets = Math.min(100, Math.max(1, Number(tableMatch[2])));
      const repsRaw = tableMatch[3].trim();
      const restRaw = tableMatch[4].trim();
      const obsRaw = (tableMatch[5] ?? '').trim();

      const repNumbers = repsRaw.match(/\d+/g);
      const parsedRep = repNumbers ? Number(repNumbers[repNumbers.length - 1]) : 10;
      const reps = Math.min(1000, Math.max(1, parsedRep));

      const noteParts = [
        currentGroup ? `[${currentGroup}]` : '',
        `${repsRaw} reps`,
        `Descanso ${restRaw}`,
        obsRaw,
      ].filter(Boolean);

      if (exerciseName.length >= 2) {
        results.push({
          id: `workout-${results.length + 1}`,
          selected: true,
          exercise: exerciseName.slice(0, 120),
          sets,
          reps,
          load_kg: '',
          notes: noteParts.join(' · ').slice(0, 400),
        });
      }
    }
  }

  return results.slice(0, 40);
}
