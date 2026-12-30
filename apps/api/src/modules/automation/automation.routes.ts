import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  AutomationError,
  createRecurrenceRule,
  createReminder,
  deleteRecurrenceRule,
  deleteReminder,
  generateRecurrencesForMonth,
  listRecurrenceRules,
  listReminders,
  sendReminderEmail,
  updateRecurrenceRule,
  updateReminder,
} from './automation.service.js';

const uuidSchema = z.string().uuid('Identificador inválido.');
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const createRecurrenceSchema = z.object({
  kind: z.enum(['finance_income', 'finance_expense', 'shopping_item'], {
    errorMap: () => ({ message: 'Tipo de recorrência inválido.' }),
  }),
  title: z
    .string({ required_error: 'Título é obrigatório.' })
    .trim()
    .min(1, 'Título é obrigatório.')
    .max(160, 'Título deve ter no máximo 160 caracteres.'),
  category: z
    .string({ required_error: 'Categoria é obrigatória.' })
    .trim()
    .min(1, 'Categoria é obrigatória.')
    .max(60, 'Categoria deve ter no máximo 60 caracteres.'),
  amount_cents: z
    .number()
    .int('Valor deve ser inteiro em centavos.')
    .positive('Valor deve ser maior que zero.')
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .optional(),
  quantity: z.string().trim().min(1).max(40).nullable().optional(),
  shopping_list_id: z.string().uuid('Lista de compras inválida.').nullable().optional(),
  frequency: z.enum(['daily', 'weekly', 'monthly'], {
    errorMap: () => ({ message: 'Frequência deve ser diária, semanal ou mensal.' }),
  }),
  day_of_week: z.number().int().min(0).max(6).nullable().optional(),
  day_of_month: z.number().int().min(1).max(31).nullable().optional(),
  start_date: z
    .string({ required_error: 'Data inicial é obrigatória.' })
    .regex(dateRegex, 'Data inicial deve estar no formato AAAA-MM-DD.'),
});

const updateRecurrenceSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  amount_cents: z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .optional(),
  quantity: z.string().trim().min(1).max(40).nullable().optional(),
  frequency: z.enum(['daily', 'weekly', 'monthly']).optional(),
  day_of_week: z.number().int().min(0).max(6).nullable().optional(),
  day_of_month: z.number().int().min(1).max(31).nullable().optional(),
  active: z.boolean().optional(),
});

const generateSchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'Mês deve estar no formato AAAA-MM.')
      .optional(),
  })
  .optional();

const createReminderSchema = z.object({
  module: z.enum([
    'habits',
    'finances',
    'shopping',
    'meals',
    'reading',
    'personal',
    'general',
  ]),
  title: z
    .string({ required_error: 'Título é obrigatório.' })
    .trim()
    .min(1, 'Título é obrigatório.')
    .max(160, 'Título deve ter no máximo 160 caracteres.'),
  notes: z.string().trim().max(400).nullable().optional(),
  remind_date: z
    .string({ required_error: 'Data é obrigatória.' })
    .regex(dateRegex, 'Data deve estar no formato AAAA-MM-DD.'),
  remind_time: z
    .string()
    .regex(timeRegex, 'Horário deve estar no formato HH:MM.')
    .optional(),
  channel: z.enum(['in_app', 'email']).optional(),
});

const updateReminderSchema = z.object({
  module: z
    .enum(['habits', 'finances', 'shopping', 'meals', 'reading', 'personal', 'general'])
    .optional(),
  title: z.string().trim().min(1).max(160).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  remind_date: z.string().regex(dateRegex, 'Data inválida.').optional(),
  remind_time: z.string().regex(timeRegex, 'Horário inválido.').optional(),
  channel: z.enum(['in_app', 'email']).optional(),
  status: z.enum(['pending', 'done', 'dismissed']).optional(),
});

export async function automationRoutes(app: FastifyInstance): Promise<void> {
  // Recurrences
  app.get('/recurrences', { preHandler: [authenticate] }, async (request, reply) => {
    const recurrences = await listRecurrenceRules(request.userId);
    return reply.code(200).send({ recurrences });
  });

  app.post(
    '/recurrences',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createRecurrenceSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de recorrência inválidos.',
        });
      }

      try {
        const recurrence = await createRecurrenceRule(request.userId, parsed.data);
        return reply.code(201).send({ recurrence });
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/recurrences/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de recorrência inválido.',
        });
      }
      const parsed = updateRecurrenceSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const recurrence = await updateRecurrenceRule(
          idParsed.data,
          request.userId,
          parsed.data
        );
        return reply.code(200).send({ recurrence });
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/recurrences/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de recorrência inválido.',
        });
      }

      try {
        await deleteRecurrenceRule(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/recurrences/generate',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = generateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos.',
        });
      }

      try {
        const result = await generateRecurrencesForMonth(
          request.userId,
          parsed.data?.month
        );
        return reply.code(200).send(result);
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Reminders
  app.get('/reminders', { preHandler: [authenticate] }, async (request, reply) => {
    const query = request.query as { status?: string };
    const status =
      query.status === 'pending' ||
      query.status === 'done' ||
      query.status === 'dismissed'
        ? query.status
        : undefined;
    const reminders = await listReminders(request.userId, status);
    return reply.code(200).send({ reminders });
  });

  app.post(
    '/reminders',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createReminderSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de lembrete inválidos.',
        });
      }

      try {
        const reminder = await createReminder(request.userId, parsed.data);
        return reply.code(201).send({ reminder });
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/reminders/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de lembrete inválido.',
        });
      }
      const parsed = updateReminderSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const reminder = await updateReminder(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ reminder });
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/reminders/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de lembrete inválido.',
        });
      }

      try {
        await deleteReminder(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
    '/reminders/:id/send-email',
    {
      preHandler: [requireCsrfHeader, authenticate],
      config: {
        rateLimit: {
          max: 5,
          timeWindow: '15 minutes',
          keyGenerator: (request) =>
            request.userId
              ? `reminder-email:${request.userId}`
              : `reminder-email:${request.ip}`,
          errorResponseBuilder: (_request, context) => ({
            statusCode: 429,
            error: 'TooManyRequests',
            message: `Muitos envios de lembrete por e-mail. Tente novamente em ${context.after}.`,
          }),
        },
      },
    },
    async (request, reply) => {
      const idParsed = uuidSchema.safeParse((request.params as { id: string }).id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Identificador de lembrete inválido.',
        });
      }

      try {
        const reminder = await sendReminderEmail(idParsed.data, request.userId);
        return reply.code(200).send({ reminder });
      } catch (error: unknown) {
        if (error instanceof AutomationError) {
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
