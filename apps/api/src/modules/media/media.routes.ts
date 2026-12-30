import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  createMediaItemForUser,
  deleteMediaItemForUser,
  findMediaItemsByUser,
  updateMediaItemForUser,
} from './media.repository.js';

const uuidSchema = z.string().uuid('ID inválido.');
const kindSchema = z.enum(['movie', 'game']);
const statusSchema = z.enum(['backlog', 'in_progress', 'completed', 'dropped']);
const imageDataUrlSchema = z
  .string()
  .max(200_000, 'Capa excede o limite permitido.')
  .regex(
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
    'Formato de imagem inválido. Use PNG, JPEG ou WebP.'
  );

const listQuerySchema = z.object({
  kind: kindSchema.optional(),
});

const createMediaSchema = z.object({
  kind: kindSchema,
  title: z.string().trim().min(1, 'Título é obrigatório.').max(140),
  subtitle: z.string().trim().max(120).nullable().optional(),
  status: statusSchema.optional(),
  progress_current: z.number().int().min(0).max(100000).optional(),
  progress_total: z.number().int().min(1).max(100000).optional(),
  progress_unit: z.string().trim().min(1).max(16).optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  cover_image_url: imageDataUrlSchema.nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const updateMediaSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  subtitle: z.string().trim().max(120).nullable().optional(),
  status: statusSchema.optional(),
  progress_current: z.number().int().min(0).max(100000).optional(),
  progress_total: z.number().int().min(1).max(100000).optional(),
  progress_unit: z.string().trim().min(1).max(16).optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  cover_image_url: imageDataUrlSchema.nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  app.get('/media', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Parâmetro "kind" inválido (use movie ou game).',
      });
    }
    const items = await findMediaItemsByUser(request.userId, query.data.kind);
    return reply.code(200).send({ items });
  });

  app.post(
    '/media',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createMediaSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de mídia inválidos.',
        });
      }
      const item = await createMediaItemForUser(request.userId, parsed.data);
      return reply.code(201).send({ item });
    }
  );

  app.patch(
    '/media/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de mídia inválido.',
        });
      }

      const parsed = updateMediaSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      const item = await updateMediaItemForUser(
        idParsed.data,
        request.userId,
        parsed.data
      );
      if (!item) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Item não encontrado.',
        });
      }
      return reply.code(200).send({ item });
    }
  );

  app.delete(
    '/media/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de mídia inválido.',
        });
      }

      const deleted = await deleteMediaItemForUser(idParsed.data, request.userId);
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
