import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../auth/auth.middleware.js';
import {
  createTransaction,
  deleteTransaction,
  FinanceError,
  getFinanceSummary,
  listTransactions,
  updateTransaction,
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
}
