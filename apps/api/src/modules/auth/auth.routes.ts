import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AuthError, loginUser, registerUser } from './auth.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    try {
      const response = await registerUser(parsed.data);
      return reply.code(201).send(response);
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
    }

    try {
      const response = await loginUser(parsed.data);
      return reply.code(200).send(response);
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });
}
