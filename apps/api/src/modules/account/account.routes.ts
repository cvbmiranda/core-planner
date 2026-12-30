import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import { clearRefreshCookie, setRefreshCookie } from '../auth/auth.routes.js';
import {
  AuthError,
  changeUserPassword,
  verifyCurrentPasswordForUser,
} from '../auth/auth.service.js';
import {
  deleteUserAccount,
  disableFinanceVaultPin,
  exportUserData,
  FinanceVaultError,
  getUserPreferences,
  getUserProfile,
  isValidIanaTimeZone,
  setFinanceVaultPin,
  updateUserPreferences,
  verifyFinanceVaultPin,
} from './account.service.js';

const changePasswordSchema = z.object({
  current_password: z
    .string({ required_error: 'Senha atual é obrigatória.' })
    .min(1, 'Senha atual é obrigatória.'),
  new_password: z
    .string({ required_error: 'Nova senha é obrigatória.' })
    .min(8, 'A nova senha deve ter pelo menos 8 caracteres.')
    .max(128, 'A nova senha deve ter no máximo 128 caracteres.'),
});

const deleteAccountSchema = z.object({
  password: z
    .string({ required_error: 'Senha atual é obrigatória para excluir a conta.' })
    .min(1, 'Senha atual é obrigatória para excluir a conta.'),
});

const MODULE_IDS = [
  'habits',
  'finances',
  'shopping',
  'reading',
  'meals',
  'personal',
] as const;

const AVATAR_DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const updatePreferencesSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1, 'Fuso horário inválido.')
    .max(64, 'Fuso horário inválido.')
    .refine((value) => isValidIanaTimeZone(value), {
      message: 'Fuso horário IANA inválido.',
    })
    .optional(),
  accent_color: z
    .enum(['indigo', 'emerald', 'sky', 'amber', 'violet', 'rose', 'slate'], {
      errorMap: () => ({ message: 'Paleta de destaque inválida.' }),
    })
    .optional(),
  avatar_url: z
    .string()
    .max(200_000, 'Imagem de perfil excede o limite de tamanho.')
    .refine((val) => AVATAR_DATA_URL_REGEX.test(val), {
      message: 'Formato de avatar inválido. Use PNG, JPEG ou WebP.',
    })
    .nullable()
    .optional(),
  visible_modules: z
    .array(
      z.enum(MODULE_IDS, {
        errorMap: () => ({ message: 'Módulo inválido na lista de visibilidade.' }),
      })
    )
    .max(6)
    .optional(),
  onboarding_focuses: z
    .array(
      z.enum(MODULE_IDS, {
        errorMap: () => ({ message: 'Foco inválido.' }),
      })
    )
    .max(6)
    .optional(),
  onboarding_focus: z
    .enum(MODULE_IDS, {
      errorMap: () => ({ message: 'Foco inicial inválido.' }),
    })
    .nullable()
    .optional(),
  onboarding_goal: z
    .string()
    .trim()
    .max(160, 'A meta deve ter no máximo 160 caracteres.')
    .nullable()
    .optional(),
  onboarding_completed: z.boolean().optional(),
});

const setFinanceVaultSchema = z.object({
  pin: z
    .string({ required_error: 'Informe o PIN ou senha do cofre.' })
    .min(4, 'O PIN do cofre deve ter pelo menos 4 caracteres.')
    .max(32, 'O PIN do cofre deve ter no máximo 32 caracteres.'),
  current_pin: z.string().min(1).max(32).optional(),
});

const verifyFinanceVaultSchema = z.object({
  pin: z
    .string({ required_error: 'Informe o PIN do cofre.' })
    .min(1, 'Informe o PIN do cofre.')
    .max(32),
});

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    const user = await getUserProfile(request.userId);
    if (!user) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Conta de usuário não encontrada.',
      });
    }

    return reply.code(200).send({ user });
  });

  app.get('/me/preferences', { preHandler: [authenticate] }, async (request, reply) => {
    const preferences = await getUserPreferences(request.userId);
    if (!preferences) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Conta de usuário não encontrada.',
      });
    }

    return reply.code(200).send({ preferences });
  });

  app.patch(
    '/me/preferences',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = updatePreferencesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Preferências inválidas.',
        });
      }

      const preferences = await updateUserPreferences(request.userId, parsed.data);
      if (!preferences) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Conta de usuário não encontrada.',
        });
      }

      return reply.code(200).send({ preferences });
    }
  );

  app.put(
    '/me/finance-vault',
    {
      preHandler: [requireCsrfHeader, authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `finance-vault-set:${request.userId}:${request.ip}`
              : `finance-vault-set:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas no cofre financeiro. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = setFinanceVaultSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'PIN inválido.',
        });
      }

      try {
        const preferences = await setFinanceVaultPin(
          request.userId,
          parsed.data.pin,
          parsed.data.current_pin
        );
        return reply.code(200).send({ preferences });
      } catch (error: unknown) {
        if (error instanceof FinanceVaultError) {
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
    '/me/finance-vault/verify',
    {
      preHandler: [requireCsrfHeader, authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `finance-vault-verify:${request.userId}:${request.ip}`
              : `finance-vault-verify:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de desbloqueio. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = verifyFinanceVaultSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Informe o PIN do cofre.',
        });
      }

      try {
        const valid = await verifyFinanceVaultPin(request.userId, parsed.data.pin);
        if (!valid) {
          return reply.code(401).send({
            error: 'Unauthorized',
            message: 'PIN do cofre financeiro incorreto.',
          });
        }
        return reply.code(200).send({ unlocked: true });
      } catch (error: unknown) {
        if (error instanceof FinanceVaultError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.delete(
    '/me/finance-vault',
    {
      preHandler: [requireCsrfHeader, authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `finance-vault-del:${request.userId}:${request.ip}`
              : `finance-vault-del:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas no cofre financeiro. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = verifyFinanceVaultSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Informe o PIN atual do cofre.',
        });
      }

      try {
        const preferences = await disableFinanceVaultPin(request.userId, parsed.data.pin);
        return reply.code(200).send({ preferences });
      } catch (error: unknown) {
        if (error instanceof FinanceVaultError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.get('/me/export', { preHandler: [authenticate] }, async (request, reply) => {
    const exported = await exportUserData(request.userId);
    if (!exported) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'Conta de usuário não encontrada.',
      });
    }

    return reply.code(200).send(exported);
  });

  app.post(
    '/me/password',
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `change-password:${request.userId}:${request.ip}`
              : `change-password:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de alteração de senha. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = changePasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      try {
        const userAgent = request.headers['user-agent'] ?? null;
        const { token, refreshToken } = await changeUserPassword(
          request.userId,
          parsed.data.current_password,
          parsed.data.new_password,
          userAgent
        );
        setRefreshCookie(reply, refreshToken);
        return reply.code(200).send({ token });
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

  app.delete(
    '/me',
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `delete-account:${request.userId}:${request.ip}`
              : `delete-account:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitas tentativas de exclusão de conta. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const parsed = deleteAccountSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message:
            parsed.error.issues[0]?.message ??
            'Senha atual é obrigatória para excluir a conta.',
        });
      }

      try {
        await verifyCurrentPasswordForUser(request.userId, parsed.data.password);
      } catch (error: unknown) {
        if (error instanceof AuthError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }

      const deleted = await deleteUserAccount(request.userId);
      if (!deleted) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Conta de usuário não encontrada.',
        });
      }

      clearRefreshCookie(reply);
      return reply.code(204).send();
    }
  );
}
