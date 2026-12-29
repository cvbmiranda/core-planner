import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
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
}
