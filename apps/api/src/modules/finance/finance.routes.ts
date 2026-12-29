import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  createFinanceGoal,
  createTransaction,
  deleteCategoryLimit,
  deleteFinanceGoal,
  deleteTransaction,
  FinanceError,
  getFinanceSummary,
  listCategoryLimits,
  listFinanceGoals,
  listTransactions,
  updateFinanceGoal,
  updateTransaction,
  upsertCategoryLimit,
} from './finance.service.js';

const uuidSchema = z.string().uuid('Invalid transaction ID');
const transactionTypeSchema = z.enum(['income', 'expense']);

const summaryQuerySchema = z.object({
  month: z.string().optional(),
});

const listTransactionsQuerySchema = z.object({
  month: z.string().optional(),
  type: transactionTypeSchema.optional(),
});

const createTransactionSchema = z.object({
  type: transactionTypeSchema,
  category: z.string().trim().min(1, 'Categoria é obrigatória.').max(60),
  description: z.string().trim().min(1, 'Descrição é obrigatória.').max(160),
  amount_cents: z
    .number()
    .int('Valor deve ser um inteiro em centavos.')
    .positive('Valor deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor excede o limite seguro.'),
  occurred_at: z.string().trim().min(1, 'Data é obrigatória.'),
});

const updateTransactionSchema = z.object({
  type: transactionTypeSchema.optional(),
  category: z.string().trim().min(1, 'Categoria não pode ser vazia.').max(60).optional(),
  description: z
    .string()
    .trim()
    .min(1, 'Descrição não pode ser vazia.')
    .max(160)
    .optional(),
  amount_cents: z
    .number()
    .int('Valor deve ser um inteiro em centavos.')
    .positive('Valor deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor excede o limite seguro.')
    .optional(),
  occurred_at: z.string().trim().min(1, 'Data inválida.').optional(),
});

const upsertCategoryLimitSchema = z.object({
  category: z
    .string({ required_error: 'Categoria é obrigatória.' })
    .trim()
    .min(1, 'Categoria é obrigatória.')
    .max(60, 'Categoria deve ter no máximo 60 caracteres.'),
  monthly_limit_cents: z
    .number({ required_error: 'Limite mensal é obrigatório.' })
    .int('Limite deve ser um inteiro em centavos.')
    .positive('Limite deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Limite excede o limite seguro.'),
});

const goalKindSchema = z.enum(['goal', 'wishlist'], {
  errorMap: () => ({ message: 'Tipo deve ser "goal" ou "wishlist".' }),
});

const createFinanceGoalSchema = z.object({
  kind: goalKindSchema,
  title: z
    .string({ required_error: 'Título é obrigatório.' })
    .trim()
    .min(1, 'Título é obrigatório.')
    .max(120, 'Título deve ter no máximo 120 caracteres.'),
  target_cents: z
    .number({ required_error: 'Valor alvo é obrigatório.' })
    .int('Valor alvo deve ser um inteiro em centavos.')
    .positive('Valor alvo deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor alvo excede o limite seguro.'),
  saved_cents: z
    .number()
    .int('Valor acumulado deve ser um inteiro em centavos.')
    .min(0, 'Valor acumulado não pode ser negativo.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor acumulado excede o limite seguro.')
    .optional(),
  target_date: z.string().trim().min(1).nullable().optional(),
});

const updateFinanceGoalSchema = z.object({
  kind: goalKindSchema.optional(),
  title: z
    .string()
    .trim()
    .min(1, 'Título não pode ser vazio.')
    .max(120, 'Título deve ter no máximo 120 caracteres.')
    .optional(),
  target_cents: z
    .number()
    .int('Valor alvo deve ser um inteiro em centavos.')
    .positive('Valor alvo deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor alvo excede o limite seguro.')
    .optional(),
  saved_cents: z
    .number()
    .int('Valor acumulado deve ser um inteiro em centavos.')
    .min(0, 'Valor acumulado não pode ser negativo.')
    .max(Number.MAX_SAFE_INTEGER, 'Valor acumulado excede o limite seguro.')
    .optional(),
  add_cents: z
    .number()
    .int('Aporte deve ser um inteiro em centavos.')
    .positive('Aporte deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER, 'Aporte excede o limite seguro.')
    .optional(),
  target_date: z.string().trim().min(1).nullable().optional(),
});

export async function financeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/finance/summary', { preHandler: [authenticate] }, async (request, reply) => {
    const query = summaryQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
      });
    }

    try {
      const summary = await getFinanceSummary(request.userId, query.data.month);
      return reply.code(200).send({ summary });
    } catch (error: unknown) {
      if (error instanceof FinanceError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.get(
    '/finance/transactions',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const query = listTransactionsQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: query.error.issues[0]?.message ?? 'Invalid query parameters.',
        });
      }

      try {
        const transactions = await listTransactions(request.userId, query.data);
        return reply.code(200).send({ transactions });
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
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
    '/finance/transactions',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const parsed = createTransactionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
        });
      }

      try {
        const transaction = await createTransaction(request.userId, parsed.data);
        return reply.code(201).send({ transaction });
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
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
    '/finance/transactions/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'ID da transação inválido.',
        });
      }

      const parsed = updateTransactionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const transaction = await updateTransaction(
          idParsed.data,
          request.userId,
          parsed.data
        );
        return reply.code(200).send({ transaction });
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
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
    '/finance/transactions/:id',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse(request.params.id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: idParsed.error.issues[0]?.message ?? 'Invalid transaction ID.',
        });
      }

      try {
        await deleteTransaction(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Category limits
  app.get('/finance/limits', { preHandler: [authenticate] }, async (request, reply) => {
    const limits = await listCategoryLimits(request.userId);
    return reply.code(200).send({ limits });
  });

  app.put(
    '/finance/limits',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = upsertCategoryLimitSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de limite inválidos.',
        });
      }

      const limit = await upsertCategoryLimit(request.userId, parsed.data);
      return reply.code(200).send({ limit });
    }
  );

  app.delete(
    '/finance/limits/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de limite inválido.',
        });
      }

      try {
        await deleteCategoryLimit(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Goals & wishlist
  app.get('/finance/goals', { preHandler: [authenticate] }, async (request, reply) => {
    const goals = await listFinanceGoals(request.userId);
    return reply.code(200).send({ goals });
  });

  app.post(
    '/finance/goals',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createFinanceGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de meta inválidos.',
        });
      }

      try {
        const goal = await createFinanceGoal(request.userId, parsed.data);
        return reply.code(201).send({ goal });
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.patch(
    '/finance/goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de meta inválido.',
        });
      }

      const parsed = updateFinanceGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const goal = await updateFinanceGoal(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ goal });
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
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
    '/finance/goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de meta inválido.',
        });
      }

      try {
        await deleteFinanceGoal(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof FinanceError) {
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
