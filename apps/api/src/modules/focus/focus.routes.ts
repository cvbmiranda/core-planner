import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  createFocusSession,
  createStudyGoal,
  createUrgentTask,
  deleteStudyGoal,
  deleteUrgentTask,
  FocusError,
  getDailyCheckin,
  listDailyCheckins,
  listFocusSessions,
  listStudyGoals,
  listUrgentTasks,
  updateStudyGoal,
  updateUrgentTask,
  upsertDailyCheckin,
} from './focus.service.js';

const uuidSchema = z.string().uuid('ID inválido.');
const prioritySchema = z.enum(['high', 'medium', 'low'], {
  errorMap: () => ({ message: 'Prioridade deve ser "high", "medium" ou "low".' }),
});
const taskStatusSchema = z.enum(['todo', 'in_progress', 'done'], {
  errorMap: () => ({ message: 'Status deve ser "todo", "in_progress" ou "done".' }),
});

const listSessionsQuerySchema = z.object({
  date: z.string().optional(),
});

const createSessionSchema = z.object({
  label: z
    .string()
    .trim()
    .max(120, 'Rótulo deve ter no máximo 120 caracteres.')
    .optional(),
  duration_minutes: z
    .number({ required_error: 'Duração é obrigatória.' })
    .int('Duração deve ser um número inteiro de minutos.')
    .min(1, 'Duração mínima é de 1 minuto.')
    .max(360, 'Duração máxima é de 360 minutos.'),
  session_date: z
    .string({ required_error: 'Data da sessão é obrigatória.' })
    .trim()
    .min(1, 'Data da sessão é obrigatória.'),
});

const createUrgentTaskSchema = z.object({
  title: z
    .string({ required_error: 'Título é obrigatório.' })
    .trim()
    .min(1, 'Título é obrigatório.')
    .max(160, 'Título deve ter no máximo 160 caracteres.'),
  priority: prioritySchema.optional(),
  status: taskStatusSchema.optional(),
  tag: z
    .string()
    .trim()
    .max(40, 'Etiqueta deve ter no máximo 40 caracteres.')
    .nullable()
    .optional(),
  due_date: z.string().trim().min(1).nullable().optional(),
});

const updateUrgentTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Título não pode ser vazio.')
    .max(160, 'Título deve ter no máximo 160 caracteres.')
    .optional(),
  priority: prioritySchema.optional(),
  status: taskStatusSchema.optional(),
  tag: z
    .string()
    .trim()
    .max(40, 'Etiqueta deve ter no máximo 40 caracteres.')
    .nullable()
    .optional(),
  due_date: z.string().trim().min(1).nullable().optional(),
  completed: z.boolean().optional(),
});

const listCheckinsQuerySchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
});

const upsertCheckinSchema = z.object({
  mood: z
    .number({ required_error: 'Humor é obrigatório.' })
    .int('Humor deve ser um número inteiro.')
    .min(1, 'Humor deve estar entre 1 e 5.')
    .max(5, 'Humor deve estar entre 1 e 5.'),
  energy: z
    .number({ required_error: 'Energia é obrigatória.' })
    .int('Energia deve ser um número inteiro.')
    .min(1, 'Energia deve estar entre 1 e 5.')
    .max(5, 'Energia deve estar entre 1 e 5.'),
  focus_note: z
    .string()
    .trim()
    .max(400, 'Nota de foco deve ter no máximo 400 caracteres.')
    .nullable()
    .optional(),
});

const studyGoalStatusSchema = z.enum(['active', 'completed', 'paused'], {
  errorMap: () => ({ message: 'Status deve ser "active", "completed" ou "paused".' }),
});

const createStudyGoalSchema = z.object({
  title: z
    .string({ required_error: 'Título do objetivo é obrigatório.' })
    .trim()
    .min(1, 'Título do objetivo é obrigatório.')
    .max(120, 'Título deve ter no máximo 120 caracteres.'),
  category: z.string().trim().max(60).nullable().optional(),
  target_minutes: z.number().int().min(15).max(100000).optional(),
  weekly_goal_minutes: z.number().int().min(15).max(10080).optional(),
  deadline: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(600).nullable().optional(),
});

const updateStudyGoalSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().max(60).nullable().optional(),
  target_minutes: z.number().int().min(15).max(100000).optional(),
  logged_minutes: z.number().int().min(0).max(1000000).optional(),
  add_minutes: z.number().int().min(-600).max(600).optional(),
  weekly_goal_minutes: z.number().int().min(15).max(10080).optional(),
  deadline: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(600).nullable().optional(),
  status: studyGoalStatusSchema.optional(),
});

export async function focusRoutes(app: FastifyInstance): Promise<void> {
  // Focus sessions
  app.get('/focus/sessions', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listSessionsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Parâmetros inválidos.',
      });
    }

    try {
      const sessions = await listFocusSessions(request.userId, query.data.date);
      return reply.code(200).send({ sessions });
    } catch (error: unknown) {
      if (error instanceof FocusError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.post(
    '/focus/sessions',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de sessão inválidos.',
        });
      }

      try {
        const session = await createFocusSession(request.userId, parsed.data);
        return reply.code(201).send({ session });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Urgent tasks
  app.get('/focus/urgencies', { preHandler: [authenticate] }, async (request, reply) => {
    const urgencies = await listUrgentTasks(request.userId);
    return reply.code(200).send({ urgencies });
  });

  app.post(
    '/focus/urgencies',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createUrgentTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados da tarefa inválidos.',
        });
      }

      try {
        const urgency = await createUrgentTask(request.userId, parsed.data);
        return reply.code(201).send({ urgency });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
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
    '/focus/urgencies/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID da tarefa urgente inválido.',
        });
      }

      const parsed = updateUrgentTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const urgency = await updateUrgentTask(
          idParsed.data,
          request.userId,
          parsed.data
        );
        return reply.code(200).send({ urgency });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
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
    '/focus/urgencies/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID da tarefa urgente inválido.',
        });
      }

      try {
        await deleteUrgentTask(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof FocusError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Daily check-ins
  app.get('/focus/checkins', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listCheckinsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: query.error.issues[0]?.message ?? 'Parâmetros inválidos.',
      });
    }

    try {
      const checkins = await listDailyCheckins(request.userId, query.data);
      return reply.code(200).send({ checkins });
    } catch (error: unknown) {
      if (error instanceof FocusError) {
        return reply.code(error.statusCode).send({
          error: error.name,
          message: error.message,
        });
      }
      throw error;
    }
  });

  app.get(
    '/focus/checkins/:date',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { date } = request.params as { date: string };
      try {
        const checkin = await getDailyCheckin(request.userId, date);
        return reply.code(200).send({ checkin });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  app.put(
    '/focus/checkins/:date',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { date } = request.params as { date: string };
      const parsed = upsertCheckinSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de check-in inválidos.',
        });
      }

      try {
        const checkin = await upsertDailyCheckin(request.userId, date, parsed.data);
        return reply.code(200).send({ checkin });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Study goals
  app.get(
    '/focus/study-goals',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const goals = await listStudyGoals(request.userId);
      return reply.code(200).send({ goals });
    }
  );

  app.post(
    '/focus/study-goals',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createStudyGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message:
            parsed.error.issues[0]?.message ?? 'Dados de objetivo de estudo inválidos.',
        });
      }

      try {
        const goal = await createStudyGoal(request.userId, parsed.data);
        return reply.code(201).send({ goal });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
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
    '/focus/study-goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de objetivo inválido.',
        });
      }

      const parsed = updateStudyGoalSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de atualização inválidos.',
        });
      }

      try {
        const goal = await updateStudyGoal(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ goal });
      } catch (error: unknown) {
        if (error instanceof FocusError) {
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
    '/focus/study-goals/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de objetivo inválido.',
        });
      }

      try {
        await deleteStudyGoal(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof FocusError) {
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
