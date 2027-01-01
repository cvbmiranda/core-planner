import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createDreamBoardItemForUser,
  createLifeGoalForUser,
  createSubtaskForUser,
  deleteDreamBoardItemForUser,
  deleteLifeGoalForUser,
  deleteSubtaskForUser,
  LifeGoalError,
  listDreamBoardForUser,
  listLifeGoalsForUser,
  toggleSubtaskForUser,
  updateLifeGoalForUser,
} from './life-goals.repository.js';
import {
  createPersonalNote,
  deletePersonalNote,
  getQuoteOfTheDay,
  listPersonalNotes,
  PersonalError,
  updatePersonalNote,
} from './personal.service.js';

const uuidSchema = z.string().uuid('Invalid note ID');
const kindSchema = z.enum([
  'motivation',
  'affirmation',
  'strength',
  'weakness',
  'gratitude',
]);

const listQuerySchema = z.object({
  kind: kindSchema.optional(),
});

const quoteQuerySchema = z.object({
  date: z.string().optional(),
});

const createNoteSchema = z.object({
  kind: kindSchema,
  title: z.string().trim().min(1, 'Title is required').max(120),
  content: z.string().trim().min(1, 'Content is required').max(1000),
});

const updateNoteSchema = z.object({
  kind: kindSchema.optional(),
  title: z.string().trim().min(1, 'Title cannot be empty').max(120).optional(),
  content: z.string().trim().min(1, 'Content cannot be empty').max(1000).optional(),
});

const lifeGoalCategorySchema = z.enum([
  'pessoal',
  'saude',
  'carreira',
  'estudos',
  'financas',
  'leitura',
]);
const lifeGoalStatusSchema = z.enum(['active', 'completed', 'archived']);
const optionalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data alvo deve estar no formato AAAA-MM-DD.')
  .refine((v) => isValidCalendarDate(v), { message: 'Data alvo inválida.' })
  .nullable()
  .optional();

const createLifeGoalSchema = z.object({
  title: z
    .string({ required_error: 'Título da meta é obrigatório.' })
    .trim()
    .min(1, 'Título da meta é obrigatório.')
    .max(140, 'Título deve ter no máximo 140 caracteres.'),
  category: lifeGoalCategorySchema.optional(),
  target_date: optionalDateSchema,
  linked_habit_id: z.string().uuid('ID de hábito inválido.').nullable().optional(),
  linked_book_id: z.string().uuid('ID de livro inválido.').nullable().optional(),
  target_count: z
    .number()
    .int('Meta de contagem deve ser um número inteiro.')
    .min(1, 'Meta de contagem deve ser no mínimo 1.')
    .max(10000, 'Meta de contagem deve ser no máximo 10000.')
    .optional(),
});

const updateLifeGoalSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  category: lifeGoalCategorySchema.optional(),
  target_date: optionalDateSchema,
  linked_habit_id: z.string().uuid('ID de hábito inválido.').nullable().optional(),
  linked_book_id: z.string().uuid('ID de livro inválido.').nullable().optional(),
  target_count: z.number().int().min(1).max(10000).optional(),
  status: lifeGoalStatusSchema.optional(),
});

const createSubtaskSchema = z.object({
  title: z
    .string({ required_error: 'Título da subtarefa é obrigatório.' })
    .trim()
    .min(1, 'Título da subtarefa é obrigatório.')
    .max(160, 'Subtarefa deve ter no máximo 160 caracteres.'),
});

const toggleSubtaskSchema = z.object({
  completed: z.boolean({ required_error: 'Campo completed é obrigatório.' }),
});

const IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const createDreamItemSchema = z.object({
  title: z
    .string({ required_error: 'Título do sonho é obrigatório.' })
    .trim()
    .min(1, 'Título do sonho é obrigatório.')
    .max(120, 'Título deve ter no máximo 120 caracteres.'),
  category: z.string().trim().min(1).max(40).optional(),
  note: z.string().trim().max(500).nullable().optional(),
  image_url: z
    .string()
    .trim()
    .max(250_000, 'Imagem excede o limite de tamanho.')
    .refine(
      (v) => v.startsWith('https://') || IMAGE_DATA_URL_REGEX.test(v),
      'Imagem deve ser uma URL https:// ou arquivo PNG/JPEG/WebP.'
    )
    .nullable()
    .optional(),
  target_year: z
    .number()
    .int()
    .min(2024, 'Ano alvo inválido.')
    .max(2100, 'Ano alvo inválido.')
    .nullable()
    .optional(),
});

export async function personalRoutes(app: FastifyInstance): Promise<void> {
  app.get('/personal/notes', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
      });
    }

    const notes = await listPersonalNotes(request.userId, query.data.kind);
    return reply.code(200).send({ notes });
  });

  app.post('/personal/notes', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createNoteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    const note = await createPersonalNote(request.userId, parsed.data);
    return reply.code(201).send({ note });
  });

  app.patch<{ Params: { id: string } }>(
    '/personal/notes/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid note ID.',
        });
      }

      const parsed = updateNoteSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const note = await updatePersonalNote(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ note });
      } catch (error: unknown) {
        if (error instanceof PersonalError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/personal/notes/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid note ID.',
        });
      }

      try {
        await deletePersonalNote(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof PersonalError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.get(
    '/personal/quote-of-the-day',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const query = quoteQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
        });
      }

      try {
        const quote = await getQuoteOfTheDay(request.userId, query.data.date);
        return reply.code(200).send({ quote });
      } catch (error: unknown) {
        if (error instanceof PersonalError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Life Goals linked to habits/books + subtasks
  app.get(
    '/personal/life-goals',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const goals = await listLifeGoalsForUser(request.userId);
      return reply.code(200).send({ goals });
    }
  );

  app.post(
    '/personal/life-goals',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createLifeGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados da meta inválidos.',
        });
      }

      try {
        const goal = await createLifeGoalForUser(request.userId, parsed.data);
        return reply.code(201).send({ goal });
      } catch (error: unknown) {
        if (error instanceof LifeGoalError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.patch<{ Params: { id: string } }>(
    '/personal/life-goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de meta inválido.',
        });
      }
      const parsed = updateLifeGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      try {
        const goal = await updateLifeGoalForUser(
          idParsed.data,
          request.userId,
          parsed.data
        );
        if (!goal) {
          return reply.code(404).send({
            error: 'NotFound',
            message: 'Meta não encontrada.',
          });
        }
        return reply.code(200).send({ goal });
      } catch (error: unknown) {
        if (error instanceof LifeGoalError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/personal/life-goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de meta inválido.',
        });
      }

      const deleted = await deleteLifeGoalForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Meta não encontrada.',
        });
      }
      return reply.code(204).send();
    }
  );

  app.post<{ Params: { id: string } }>(
    '/personal/life-goals/:id/subtasks',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de meta inválido.',
        });
      }
      const parsed = createSubtaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Subtarefa inválida.',
        });
      }

      const subtask = await createSubtaskForUser(
        idParsed.data,
        request.userId,
        parsed.data.title
      );
      if (!subtask) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Meta não encontrada.',
        });
      }
      return reply.code(201).send({ subtask });
    }
  );

  app.patch<{ Params: { id: string } }>(
    '/personal/life-goals/subtasks/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de subtarefa inválido.',
        });
      }
      const parsed = toggleSubtaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      const subtask = await toggleSubtaskForUser(
        idParsed.data,
        request.userId,
        parsed.data.completed
      );
      if (!subtask) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Subtarefa não encontrada.',
        });
      }
      return reply.code(200).send({ subtask });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/personal/life-goals/subtasks/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de subtarefa inválido.',
        });
      }

      const deleted = await deleteSubtaskForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Subtarefa não encontrada.',
        });
      }
      return reply.code(204).send();
    }
  );

  // Dream Board
  app.get(
    '/personal/dream-board',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const items = await listDreamBoardForUser(request.userId);
      return reply.code(200).send({ items });
    }
  );

  app.post(
    '/personal/dream-board',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createDreamItemSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message:
            parsed.error.issues[0]?.message ?? 'Dados do quadro de sonhos inválidos.',
        });
      }

      const item = await createDreamBoardItemForUser(request.userId, parsed.data);
      return reply.code(201).send({ item });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/personal/dream-board/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID inválido.',
        });
      }

      const deleted = await deleteDreamBoardItemForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Item não encontrado.',
        });
      }
      return reply.code(204).send();
    }
  );
}
