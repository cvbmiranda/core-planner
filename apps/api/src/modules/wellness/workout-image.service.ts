import { env } from '../../config/env.js';

export interface WorkoutImageSearchResult {
  name: string;
  muscle: string | null;
  equipment: string | null;
  image_url: string;
}

interface RawExerciseEntry {
  name?: string;
  equipment?: string | null;
  primaryMuscles?: string[];
  images?: string[];
}

const DATASET_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const IMAGE_BASE_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const CATALOG_TTL_MS = 24 * 60 * 60 * 1000;

let catalogCache: { items: RawExerciseEntry[]; fetchedAt: number } | null = null;

export function isTrustedWorkoutImageUrl(rawUrl: string): boolean {
  if (rawUrl.length > 600) return false;
  return rawUrl.startsWith(IMAGE_BASE_URL) && /\.(jpg|jpeg|png|webp)$/i.test(rawUrl);
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PT_TO_EN_PHRASES: Array<[RegExp, string]> = [
  [/supino inclinado/, 'incline dumbbell press'],
  [/supino reto/, 'barbell bench press'],
  [/supino maquina|supino/, 'machine bench press dumbbell bench press'],
  [/puxada frontal|puxada/, 'wide grip lat pulldown'],
  [/remada baixa/, 'seated cable rows'],
  [/remada com apoio|remada maquina|remada/, 'leverage iso row bent over'],
  [/desenvolvimento de ombros|desenvolvimento/, 'dumbbell shoulder press'],
  [/elevacao lateral/, 'side lateral raise'],
  [/triceps acima da cabeca|triceps frances/, 'cable rope overhead triceps extension'],
  [/triceps na polia|triceps/, 'triceps pushdown'],
  [/rosca martelo/, 'hammer curls'],
  [/rosca direta|rosca/, 'barbell curl dumbbell bicep curl'],
  [/crucifixo no peck deck|peck deck|crucifixo/, 'butterfly dumbbell flyes'],
  [/face pull/, 'face pull'],
  [/agachamento goblet/, 'goblet squat'],
  [/agachamento|hack squat/, 'barbell squat hack squat'],
  [/leg press/, 'leg press'],
  [/mesa flexora/, 'lying leg curls'],
  [/cadeira flexora/, 'seated leg curl'],
  [/cadeira extensora/, 'leg extensions'],
  [/panturrilha no leg press|panturrilha/, 'calf press standing calf raises'],
  [/prancha/, 'plank'],
  [/terra romeno|stiff/, 'romanian deadlift'],
  [/glute bridge|elevacao pelvica/, 'barbell glute bridge'],
  [/dead bug/, 'dead bug'],
  [/barra fixa/, 'pullups'],
  [/flexao/, 'pushups'],
  [/afundo|passada/, 'dumbbell lunges'],
  [/abdominal/, 'crunches'],
];

async function getExerciseCatalog(): Promise<RawExerciseEntry[]> {
  if (catalogCache && Date.now() - catalogCache.fetchedAt < CATALOG_TTL_MS) {
    return catalogCache.items;
  }
  if (env.NODE_ENV === 'test') {
    return [];
  }

  try {
    const res = await fetch(DATASET_URL, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return catalogCache?.items ?? [];
    const data = (await res.json()) as RawExerciseEntry[];
    if (Array.isArray(data) && data.length > 0) {
      catalogCache = { items: data, fetchedAt: Date.now() };
      return data;
    }
  } catch {
    // Fallback silencioso
  }
  return catalogCache?.items ?? [];
}

export async function searchWorkoutImages(
  query: string
): Promise<WorkoutImageSearchResult[]> {
  const normalizedQuery = normalizeText(query);
  if (normalizedQuery.length < 2) return [];

  const catalog = await getExerciseCatalog();
  if (catalog.length === 0) return [];

  let expanded = normalizedQuery;
  for (const [pattern, translation] of PT_TO_EN_PHRASES) {
    if (pattern.test(normalizedQuery)) {
      expanded = `${translation} ${normalizedQuery}`;
      break;
    }
  }

  const tokens = expanded.split(' ').filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];

  const scored: Array<{ score: number; item: RawExerciseEntry; imageUrl: string }> = [];

  for (const item of catalog) {
    if (!item.name || !item.images || item.images.length === 0) continue;
    const normalizedName = normalizeText(item.name);
    const normalizedEquipment = normalizeText(item.equipment ?? '');
    const normalizedMuscles = (item.primaryMuscles ?? []).map(normalizeText).join(' ');

    let score = 0;
    if (normalizedName === normalizedQuery) score += 20;
    if (normalizedName.includes(normalizedQuery)) score += 10;

    for (const token of tokens) {
      if (normalizedName.includes(token)) {
        score += token.length >= 5 ? 4 : 2;
      } else if (normalizedEquipment.includes(token)) {
        score += 1;
      } else if (normalizedMuscles.includes(token)) {
        score += 1;
      }
    }

    if (score > 0) {
      const imageUrl = `${IMAGE_BASE_URL}${item.images[0]}`;
      if (isTrustedWorkoutImageUrl(imageUrl)) {
        scored.push({ score, item, imageUrl });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const results: WorkoutImageSearchResult[] = [];
  const seen = new Set<string>();
  for (const entry of scored) {
    if (seen.has(entry.imageUrl)) continue;
    seen.add(entry.imageUrl);
    results.push({
      name: entry.item.name!,
      muscle: entry.item.primaryMuscles?.[0] ?? null,
      equipment: entry.item.equipment ?? null,
      image_url: entry.imageUrl,
    });
    if (results.length >= 6) break;
  }

  return results;
}
