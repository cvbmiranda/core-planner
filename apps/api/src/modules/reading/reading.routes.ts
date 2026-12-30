import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import {
  createBook,
  createBookQuote,
  deleteBook,
  deleteBookQuote,
  listBookQuotes,
  listBooks,
  ReadingError,
  searchBookCovers,
  updateBook,
  updateBookQuote,
} from './reading.service.js';

const uuidSchema = z.string().uuid('Invalid identifier');
const bookStatusSchema = z.enum(['reading', 'completed', 'paused']);

const TRUSTED_BOOK_COVER_HOSTS = new Set([
  'books.google.com',
  'books.googleusercontent.com',
  'covers.openlibrary.org',
]);

const bookCoverUrlSchema = z
  .string()
  .max(200_000, 'Capa excede o limite permitido.')
  .refine((val) => {
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
      return true;
    }
    if (val.length > 600) return false;
    try {
      const parsed = new URL(val);
      return (
        parsed.protocol === 'https:' && TRUSTED_BOOK_COVER_HOSTS.has(parsed.hostname)
      );
    } catch {
      return false;
    }
  }, 'URL de capa inválida. Use a busca integrada ou envie uma imagem PNG, JPEG ou WebP.');

const coverSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Informe pelo menos 2 caracteres para buscar capas.')
    .max(120, 'Termo de busca muito longo.'),
});

const createBookSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(160),
  author: z.string().trim().min(1, 'Author is required').max(120),
  total_pages: z.number().int().positive('total_pages must be greater than zero'),
  current_page: z.number().int().min(0).optional(),
  status: bookStatusSchema.optional(),
  started_at: z.string().trim().optional(),
  cover_url: bookCoverUrlSchema.nullable().optional(),
});

const updateBookSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(160).optional(),
  author: z.string().trim().min(1, 'Author cannot be empty').max(120).optional(),
  total_pages: z.number().int().positive().optional(),
  current_page: z.number().int().min(0).optional(),
  status: bookStatusSchema.optional(),
  started_at: z.string().trim().optional(),
  cover_url: bookCoverUrlSchema.nullable().optional(),
});

const createQuoteSchema = z.object({
  book_id: z.string().uuid('Invalid book ID'),
  content: z.string().trim().min(1, 'Quote content is required').max(1000),
  page_number: z.number().int().positive().nullable().optional(),
});

const updateQuoteSchema = z.object({
  content: z.string().trim().min(1, 'Quote content cannot be empty').max(1000).optional(),
  page_number: z.number().int().positive().nullable().optional(),
});

export async function readingRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/reading/cover-search',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const parsed = coverSearchQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Termo de busca inválido.',
        });
      }
      const results = await searchBookCovers(parsed.data.q);
      return reply.code(200).send({ results });
    }
  );

  app.get('/reading/books', { preHandler: [authenticate] }, async (request, reply) => {
    const books = await listBooks(request.userId);
    return reply.code(200).send({ books });
  });

  app.post('/reading/books', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createBookSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    try {
      const book = await createBook(request.userId, parsed.data);
      return reply.code(201).send({ book });
    } catch (error: unknown) {
      if (error instanceof ReadingError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/reading/books/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid book ID.',
        });
      }

      const parsed = updateBookSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const book = await updateBook(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ book });
      } catch (error: unknown) {
        if (error instanceof ReadingError) {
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
    '/reading/books/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid book ID.',
        });
      }

      try {
        await deleteBook(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof ReadingError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.get<{ Params: { id: string } }>(
    '/reading/books/:id/quotes',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid book ID.',
        });
      }

      try {
        const quotes = await listBookQuotes(idParsed.data, request.userId);
        return reply.code(200).send({ quotes });
      } catch (error: unknown) {
        if (error instanceof ReadingError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.post('/reading/quotes', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createQuoteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    try {
      const quote = await createBookQuote(request.userId, parsed.data);
      return reply.code(201).send({ quote });
    } catch (error: unknown) {
      if (error instanceof ReadingError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/reading/quotes/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid quote ID.',
        });
      }

      const parsed = updateQuoteSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const quote = await updateBookQuote(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ quote });
      } catch (error: unknown) {
        if (error instanceof ReadingError) {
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
    '/reading/quotes/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid quote ID.',
        });
      }

      try {
        await deleteBookQuote(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof ReadingError) {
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
