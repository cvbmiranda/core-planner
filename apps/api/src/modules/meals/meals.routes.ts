import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import { deleteMeal, listMeals, MealsError, upsertMeal } from './meals.service.js';

const uuidSchema = z.string().uuid('Invalid meal ID');
const dayOfWeekSchema = z.coerce.number().int().min(0).max(6);
const mealSlotSchema = z.enum(['breakfast', 'lunch', 'snack', 'dinner']);

const imageDataUrlSchema = z
  .string()
  .max(200_000, 'Imagem excede o limite permitido.')
  .regex(
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
    'Formato de imagem inválido. Use PNG, JPEG ou WebP.'
  );

const upsertMealSchema = z.object({
  title: z.string().trim().min(1, 'Meal title is required').max(140),
  notes: z.string().trim().max(400).nullable().optional(),
  image_url: imageDataUrlSchema.nullable().optional(),
});

export async function mealsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/meals', { preHandler: [authenticate] }, async (request, reply) => {
    const meals = await listMeals(request.userId);
    return reply.code(200).send({ meals });
  });

  app.put<{ Params: { dayOfWeek: string; slot: string } }>(
    '/meals/:dayOfWeek/:slot',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const dayParsed = dayOfWeekSchema.safeParse(request.params.dayOfWeek);
      if (!dayParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'dayOfWeek must be an integer between 0 and 6.',
        });
      }

      const slotParsed = mealSlotSchema.safeParse(request.params.slot);
      if (!slotParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Invalid meal slot. Expected breakfast, lunch, snack, or dinner.',
        });
      }

      const bodyParsed = upsertMealSchema.safeParse(request.body);
      if (!bodyParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: bodyParsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      const meal = await upsertMeal(
        request.userId,
        dayParsed.data,
        slotParsed.data,
        bodyParsed.data
      );
      return reply.code(200).send({ meal });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/meals/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid meal ID.',
        });
      }

      try {
        await deleteMeal(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof MealsError) {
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
