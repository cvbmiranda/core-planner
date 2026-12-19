import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { authenticate, requireCsrfHeader } from './auth.middleware.js';
import {
  AuthError,
  loginUser,
  logoutAllUserSessions,
  logoutUserSession,
  refreshUserSession,
  registerUser,
} from './auth.service.js';

export const REFRESH_COOKIE_NAME = 'cp_refresh_token';

export function setRefreshCookie(reply: FastifyReply, rawToken: string): void {
  reply.setCookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
  });
}

export function clearRefreshCookie(reply: FastifyReply): void {
  reply.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  });
}

const registerSchema = z.object({
  name: z
    .string({ required_error: 'Nome é obrigatório.' })
    .trim()
    .min(1, 'Nome é obrigatório.')
    .max(120, 'Nome deve ter no máximo 120 caracteres.'),
  email: z
    .string({ required_error: 'E-mail é obrigatório.' })
    .trim()
    .max(254, 'E-mail deve ter no máximo 254 caracteres.')
    .email('Endereço de e-mail inválido.'),
  password: z
    .string({ required_error: 'Senha é obrigatória.' })
    .min(8, 'A senha deve ter pelo menos 8 caracteres.')
    .max(128, 'A senha deve ter no máximo 128 caracteres.'),
});

const loginSchema = z.object({
  email: z
    .string({ required_error: 'E-mail é obrigatório.' })
    .trim()
    .max(254, 'E-mail deve ter no máximo 254 caracteres.')
    .email('Endereço de e-mail inválido.'),
  password: z
    .string({ required_error: 'Senha é obrigatória.' })
    .min(1, 'Senha é obrigatória.'),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/auth/register',
    {
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) => `register:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de cadastro. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = registerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de cadastro inválidos.',
        });
      }

      try {
        const userAgent = request.headers['user-agent'] ?? null;
        const { token, user, refreshToken } = await registerUser(parsed.data, userAgent);
        setRefreshCookie(reply, refreshToken);
        return reply.code(201).send({ token, user });
      } catch (error: unknown) {
        if (error instanceof AuthError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          hook: 'preHandler',
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) => {
            const body = request.body as { email?: unknown } | null | undefined;
            const normalizedEmail =
              typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
            return normalizedEmail
              ? `login:${request.ip}:${normalizedEmail}`
              : `login:${request.ip}`;
          },
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de login. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de login inválidos.',
        });
      }

      try {
        const userAgent = request.headers['user-agent'] ?? null;
        const { token, user, refreshToken } = await loginUser(parsed.data, userAgent);
        setRefreshCookie(reply, refreshToken);
        return reply.code(200).send({ token, user });
      } catch (error: unknown) {
        if (error instanceof AuthError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.post(
    '/auth/refresh',
    {
      preHandler: [requireCsrfHeader],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '15 minutes',
          keyGenerator: (request) => `refresh:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de renovação de sessão. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const rawRefreshToken = request.cookies[REFRESH_COOKIE_NAME];
      if (!rawRefreshToken) {
        clearRefreshCookie(reply);
        return reply.code(401).send({
          error: 'Unauthorized',
          message: 'Sessão inválida ou expirada.',
        });
      }

      try {
        const userAgent = request.headers['user-agent'] ?? null;
        const { token, user, refreshToken } = await refreshUserSession(
          rawRefreshToken,
          userAgent
        );
        setRefreshCookie(reply, refreshToken);
        return reply.code(200).send({ token, user });
      } catch (error: unknown) {
        clearRefreshCookie(reply);
        if (error instanceof AuthError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.post(
    '/auth/logout',
    { preHandler: [requireCsrfHeader] },
    async (request, reply) => {
      const rawRefreshToken = request.cookies[REFRESH_COOKIE_NAME];
      await logoutUserSession(rawRefreshToken);
      clearRefreshCookie(reply);
      return reply.code(204).send();
    }
  );

  app.post('/auth/logout-all', { preHandler: [authenticate] }, async (request, reply) => {
    await logoutAllUserSessions(request.userId);
    clearRefreshCookie(reply);
    return reply.code(204).send();
  });
}
