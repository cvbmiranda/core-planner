import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import {
  createHabit,
  deleteHabit,
  HabitError,
  listHabitLogs,
  listHabits,
  updateHabit,
  upsertHabitLog,
} from './habits.service.js';

const habitColorSchema = z.enum(['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet']);
const uuidSchema = z.string().uuid('Invalid habit ID');

const createHabitSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  days_mask: z.number().int().min(1).max(127).optional(),
  color: habitColorSchema.optional(),
});

const updateHabitSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  days_mask: z.number().int().min(1).max(127).optional(),
  color: habitColorSchema.optional(),
  active: z.boolean().optional(),
});

const upsertLogBodySchema = z
  .object({
    completed: z.boolean().optional(),
  })
  .optional();

const listHabitsQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const listLogsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

export async function habitsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/habits', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listHabitsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
      });
    }

    const habits = await listHabits(request.userId, query.data.includeInactive);
    return reply.code(200).send({ habits });
  });

  app.get('/habits/logs', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listLogsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
      });
    }

    try {
      const logs = await listHabitLogs(request.userId, query.data.from, query.data.to);
      return reply.code(200).send({ logs });
    } catch (error: unknown) {
      if (error instanceof HabitError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.post('/habits', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createHabitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    const habit = await createHabit(request.userId, parsed.data);
    return reply.code(201).send({ habit });
  });

  app.patch<{ Params: { id: string } }>(
    '/habits/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid habit ID.',
        });
      }

      const parsed = updateHabitSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const habit = await updateHabit(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ habit });
      } catch (error: unknown) {
        if (error instanceof HabitError) {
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
    '/habits/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid habit ID.',
        });
      }

      try {
        await deleteHabit(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof HabitError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.put<{ Params: { id: string; date: string } }>(
    '/habits/:id/logs/:date',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid habit ID.',
        });
      }

      const bodyParsed = upsertLogBodySchema.safeParse(request.body);
      if (!bodyParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: bodyParsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const log = await upsertHabitLog(
          idParsed.data,
          request.userId,
          request.params.date,
          bodyParsed.data?.completed
        );
        return reply.code(200).send({ log });
      } catch (error: unknown) {
        if (error instanceof HabitError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );
}
