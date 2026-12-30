import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  commitStatementImport,
  createCategorizationRule,
  deleteCategorizationRule,
  formatReportCsv,
  getFinancePeriodReport,
  listCategorizationRules,
  previewStatementImport,
  updateCategorizationRule,
} from './finance-import.service.js';
import { FinanceError } from './finance.service.js';

const uuidSchema = z.string().uuid('Identificador inválido.');
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const createRuleSchema = z.object({
  pattern: z
    .string({ required_error: 'Padrão de texto é obrigatório.' })
    .trim()
    .min(1, 'Padrão de texto é obrigatório.')
    .max(120, 'Padrão deve ter no máximo 120 caracteres.'),
  direction: z.enum(['any', 'income', 'expense']).optional(),
  category: z
    .string({ required_error: 'Categoria é obrigatória.' })
    .trim()
    .min(1, 'Categoria é obrigatória.')
    .max(60, 'Categoria deve ter no máximo 60 caracteres.'),
  priority: z.number().int().min(0).max(10000).optional(),
});

const updateRuleSchema = z.object({
  pattern: z.string().trim().min(1).max(120).optional(),
  direction: z.enum(['any', 'income', 'expense']).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  priority: z.number().int().min(0).max(10000).optional(),
  active: z.boolean().optional(),
});

const previewSchema = z.object({
  format: z.enum(['csv', 'ofx'], {
    errorMap: () => ({ message: 'Formato deve ser csv ou ofx.' }),
  }),
  content: z
    .string({ required_error: 'Conteúdo do extrato é obrigatório.' })
    .min(1, 'Conteúdo do extrato está vazio.'),
});

const commitSchema = z.object({
  items: z
    .array(
      z.object({
        occurred_at: z.string().regex(dateRegex, 'Data inválida.'),
        type: z.enum(['income', 'expense']),
        description: z.string().trim().min(1).max(160),
        amount_cents: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        category: z.string().trim().min(1).max(60),
        dedup_hash: z.string().trim().min(16).max(128),
      })
    )
    .min(1, 'Selecione ao menos um lançamento para importar.')
    .max(500, 'Máximo de 500 lançamentos por importação.'),
});

const reportQuerySchema = z.object({
  from: z.string().regex(dateRegex, 'Parâmetro "from" deve ser AAAA-MM-DD.'),
  to: z.string().regex(dateRegex, 'Parâmetro "to" deve ser AAAA-MM-DD.'),
  format: z.enum(['json', 'csv']).optional(),
});

export async function financeImportRoutes(app: FastifyInstance): Promise<void> {
  // Categorization rules
  app.get('/finance/rules', { preHandler: [authenticate] }, async (request, reply) => {
    const rules = await listCategorizationRules(request.userId);
    return reply.code(200).send({ rules });
  });

  app.post(
    '/finance/rules',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createRuleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados da regra inválidos.',
        });
      }

      const rule = await createCategorizationRule(request.userId, parsed.data);
      return reply.code(201).send({ rule });
    }
  );

  app.patch(
    '/finance/rules/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de regra inválido.',
        });
      }
      const parsed = updateRuleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      try {
        const rule = await updateCategorizationRule(
          idParsed.data,
          request.userId,
          parsed.data
        );
        return reply.code(200).send({ rule });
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
    '/finance/rules/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de regra inválido.',
        });
      }

      try {
        await deleteCategorizationRule(idParsed.data, request.userId);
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

  // Import preview & commit
  app.post(
    '/finance/import/preview',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = previewSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Extrato inválido.',
        });
      }

      try {
        const preview = await previewStatementImport(request.userId, parsed.data);
        return reply.code(200).send({ preview });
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
    '/finance/import/commit',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = commitSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Lançamentos inválidos.',
        });
      }

      try {
        const result = await commitStatementImport(request.userId, parsed.data.items);
        return reply.code(201).send(result);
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

  // Period report (JSON / CSV)
  app.get('/finance/report', { preHandler: [authenticate] }, async (request, reply) => {
    const parsed = reportQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: parsed.error.issues[0]?.message ?? 'Parâmetros de relatório inválidos.',
      });
    }

    try {
      const report = await getFinancePeriodReport(
        request.userId,
        parsed.data.from,
        parsed.data.to
      );

      if (parsed.data.format === 'csv') {
        const csv = formatReportCsv(report.transactions);
        return reply
          .code(200)
          .header('Content-Type', 'text/csv; charset=utf-8')
          .header(
            'Content-Disposition',
            `attachment; filename="core-planner-relatorio-${report.from}-a-${report.to}.csv"`
          )
          .send(csv);
      }

      return reply.code(200).send({ report });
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
}
