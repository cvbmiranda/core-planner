import type {
  ApplyTemplateResponse,
  HabitColor,
  MealSlot,
  StarterTemplateId,
  StarterTemplateSummary,
} from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

interface HabitSeed {
  title: string;
  description: string;
  days_mask: number;
  color: HabitColor;
}

interface LimitSeed {
  category: string;
  monthly_limit_cents: number;
}

interface MealSeed {
  day_of_week: number;
  meal_slot: MealSlot;
  title: string;
  notes: string;
}

const HABITS_STARTER: HabitSeed[] = [
  {
    title: 'Beber 2L de água',
    description: 'Manter hidratação constante ao longo do dia',
    days_mask: 127,
    color: 'sky',
  },
  {
    title: 'Caminhar ou treinar 30 min',
    description: 'Movimento diário em ritmo sustentável',
    days_mask: 62, // Seg a Sex
    color: 'emerald',
  },
  {
    title: 'Ler 15 páginas',
    description: 'Leitura focada antes de dormir',
    days_mask: 127,
    color: 'violet',
  },
  {
    title: 'Revisar gastos do dia',
    description: 'Lançar despesas rápidas em 2 minutos',
    days_mask: 127,
    color: 'amber',
  },
];

const FINANCE_LIMITS_STARTER: LimitSeed[] = [
  { category: 'Alimentação', monthly_limit_cents: 120000 },
  { category: 'Transporte', monthly_limit_cents: 40000 },
  { category: 'Lazer', monthly_limit_cents: 35000 },
  { category: 'Contas', monthly_limit_cents: 60000 },
];

const MEALS_STARTER: MealSeed[] = [
  {
    day_of_week: 1,
    meal_slot: 'breakfast',
    title: 'Ovos mexidos com fruta e café',
    notes: 'Proteína logo cedo',
  },
  {
    day_of_week: 1,
    meal_slot: 'lunch',
    title: 'Arroz, feijão, frango grelhado e salada',
    notes: 'Prato equilibrado',
  },
  {
    day_of_week: 1,
    meal_slot: 'dinner',
    title: 'Omelete com legumes refogados',
    notes: 'Jantar leve',
  },
  {
    day_of_week: 2,
    meal_slot: 'lunch',
    title: 'Peixe assado com purê de abóbora e folhas',
    notes: 'Variar proteína',
  },
  {
    day_of_week: 3,
    meal_slot: 'lunch',
    title: 'Carne moída com arroz integral e brócolis',
    notes: 'Rico em fibras',
  },
  {
    day_of_week: 4,
    meal_slot: 'lunch',
    title: 'Frango desfiado, mandioca e salada verde',
    notes: 'Prático para marmita',
  },
  {
    day_of_week: 5,
    meal_slot: 'lunch',
    title: 'Macarrão integral ao molho de tomate e atum',
    notes: 'Rápido para sexta-feira',
  },
];

export const STARTER_TEMPLATES: StarterTemplateSummary[] = [
  {
    id: 'habits-starter',
    module: 'habits',
    title: 'Rotina Essencial',
    description: '4 hábitos diários de hidratação, movimento, leitura e finanças.',
    item_count: HABITS_STARTER.length,
  },
  {
    id: 'finance-limits-starter',
    module: 'finances',
    title: 'Limites Mensais Base',
    description: '4 tetos iniciais para Alimentação, Transporte, Lazer e Contas.',
    item_count: FINANCE_LIMITS_STARTER.length,
  },
  {
    id: 'meals-starter',
    module: 'meals',
    title: 'Cardápio Prático da Semana',
    description: '7 refeições equilibradas para iniciar a semana sem telas vazias.',
    item_count: MEALS_STARTER.length,
  },
];

export function isStarterTemplateId(value: string): value is StarterTemplateId {
  return (
    value === 'habits-starter' ||
    value === 'finance-limits-starter' ||
    value === 'meals-starter'
  );
}

export async function applyStarterTemplateForUser(
  userId: string,
  templateId: StarterTemplateId
): Promise<ApplyTemplateResponse> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let createdCount = 0;
    let skippedCount = 0;

    if (templateId === 'habits-starter') {
      const existingRes = await client.query<{ norm_title: string }>(
        `SELECT LOWER(TRIM(title)) AS norm_title
         FROM habits
         WHERE user_id = $1`,
        [userId]
      );
      const existingTitles = new Set(existingRes.rows.map((r) => r.norm_title));

      for (const item of HABITS_STARTER) {
        const key = item.title.trim().toLowerCase();
        if (existingTitles.has(key)) {
          skippedCount += 1;
          continue;
        }
        await client.query(
          `INSERT INTO habits (user_id, title, description, days_mask, color)
           VALUES ($1, $2, $3, $4, $5)`,
          [userId, item.title, item.description, item.days_mask, item.color]
        );
        existingTitles.add(key);
        createdCount += 1;
      }
    } else if (templateId === 'finance-limits-starter') {
      for (const item of FINANCE_LIMITS_STARTER) {
        const res = await client.query(
          `INSERT INTO finance_category_limits (user_id, category, monthly_limit_cents)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id, category) DO NOTHING`,
          [userId, item.category, item.monthly_limit_cents]
        );
        if (res.rowCount === 1) {
          createdCount += 1;
        } else {
          skippedCount += 1;
        }
      }
    } else {
      for (const item of MEALS_STARTER) {
        const res = await client.query(
          `INSERT INTO meal_entries (user_id, day_of_week, meal_slot, title, notes)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (user_id, day_of_week, meal_slot) DO NOTHING`,
          [userId, item.day_of_week, item.meal_slot, item.title, item.notes]
        );
        if (res.rowCount === 1) {
          createdCount += 1;
        } else {
          skippedCount += 1;
        }
      }
    }

    await client.query('COMMIT');
    return { templateId, createdCount, skippedCount };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
