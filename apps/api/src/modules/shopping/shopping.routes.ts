import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import {
  createShoppingItem,
  createShoppingList,
  deleteShoppingItem,
  listShoppingItems,
  listShoppingLists,
  ShoppingError,
  updateShoppingItem,
} from './shopping.service.js';

const uuidSchema = z.string().uuid('Invalid identifier');

const createListSchema = z.object({
  title: z.string().trim().min(1, 'List title is required').max(100),
});

const createItemSchema = z.object({
  list_id: z.string().uuid('Invalid list ID'),
  name: z.string().trim().min(1, 'Item name is required').max(120),
  category: z.string().trim().min(1, 'Category is required').max(60),
  quantity: z.string().trim().min(1).max(40).optional(),
});

const updateItemSchema = z.object({
  name: z.string().trim().min(1, 'Item name cannot be empty').max(120).optional(),
  category: z.string().trim().min(1, 'Category cannot be empty').max(60).optional(),
  quantity: z.string().trim().min(1, 'Quantity cannot be empty').max(40).optional(),
  checked: z.boolean().optional(),
});

export async function shoppingRoutes(app: FastifyInstance): Promise<void> {
  app.get('/shopping/lists', { preHandler: [authenticate] }, async (request, reply) => {
    const lists = await listShoppingLists(request.userId);
    return reply.code(200).send({ lists });
  });

  app.post('/shopping/lists', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createListSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    const list = await createShoppingList(request.userId, parsed.data);
    return reply.code(201).send({ list });
  });

  app.get<{ Params: { id: string } }>(
    '/shopping/lists/:id/items',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid list ID.',
        });
      }

      try {
        const items = await listShoppingItems(idParsed.data, request.userId);
        return reply.code(200).send({ items });
      } catch (error: unknown) {
        if (error instanceof ShoppingError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.post('/shopping/items', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = createItemSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    try {
      const item = await createShoppingItem(request.userId, parsed.data);
      return reply.code(201).send({ item });
    } catch (error: unknown) {
      if (error instanceof ShoppingError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.patch<{ Params: { id: string } }>(
    '/shopping/items/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid item ID.',
        });
      }

      const parsed = updateItemSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const item = await updateShoppingItem(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ item });
      } catch (error: unknown) {
        if (error instanceof ShoppingError) {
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
    '/shopping/items/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid item ID.',
        });
      }

      try {
        await deleteShoppingItem(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof ShoppingError) {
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
