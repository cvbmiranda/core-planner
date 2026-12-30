import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  createBodyMetricLog,
  createMedication,
  createWorkout,
  deleteBodyMetricLog,
  deleteFastingSession,
  deleteMedication,
  deleteWorkout,
  endFastingSession,
  getBodyOverview,
  getWaterLog,
  getWorkoutSchedule,
  listFastingSessions,
  listMedicationsWithLogs,
  listSleepLogs,
  listWorkouts,
  startFastingSession,
  updateMedication,
  updateWorkout,
  upsertBodyProfile,
  upsertMedicationLog,
  upsertSleepLog,
  upsertWaterLog,
  upsertWorkoutSchedule,
  WellnessError,
} from './wellness.service.js';
import {
  isTrustedWorkoutImageUrl,
  searchWorkoutImages,
} from './workout-image.service.js';

const uuidSchema = z.string().uuid('ID inválido.');
const imageDataUrlOrTrustedSchema = z
  .string()
  .max(200_000, 'Imagem excede o limite permitido.')
  .refine((val) => {
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)) {
      return true;
    }
    return isTrustedWorkoutImageUrl(val);
  }, 'Formato de imagem inválido. Use a busca integrada ou envie PNG, JPEG ou WebP.');

const imageSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, 'Informe pelo menos 2 caracteres para buscar imagens.')
    .max(120, 'Termo de busca muito longo.'),
});

const createWorkoutSchema = z.object({
  performed_date: z
    .string({ required_error: 'Data do treino é obrigatória.' })
    .trim()
    .min(1, 'Data do treino é obrigatória.'),
  exercise: z
    .string({ required_error: 'Exercício é obrigatório.' })
    .trim()
    .min(1, 'Exercício é obrigatório.')
    .max(120, 'Exercício deve ter no máximo 120 caracteres.'),
  sets: z
    .number({ required_error: 'Séries é obrigatório.' })
    .int('Séries deve ser um número inteiro.')
    .min(1, 'Informe pelo menos 1 série.')
    .max(100, 'Máximo de 100 séries.'),
  reps: z
    .number({ required_error: 'Repetições é obrigatório.' })
    .int('Repetições deve ser um número inteiro.')
    .min(1, 'Informe pelo menos 1 repetição.')
    .max(1000, 'Máximo de 1000 repetições.'),
  load_kg: z
    .number()
    .min(0, 'Carga não pode ser negativa.')
    .max(9999, 'Carga excede o limite permitido.')
    .nullable()
    .optional(),
  notes: z
    .string()
    .trim()
    .max(400, 'Observações devem ter no máximo 400 caracteres.')
    .nullable()
    .optional(),
  image_url: imageDataUrlOrTrustedSchema.nullable().optional(),
});

const updateWorkoutSchema = z.object({
  exercise: z.string().trim().min(1, 'Exercício não pode ser vazio.').max(120).optional(),
  sets: z.number().int().min(1).max(100).optional(),
  reps: z.number().int().min(1).max(1000).optional(),
  load_kg: z.number().min(0).max(9999).nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  image_url: imageDataUrlOrTrustedSchema.nullable().optional(),
});

const startFastingSchema = z.object({
  target_hours: z
    .number({ required_error: 'Meta em horas é obrigatória.' })
    .int('Meta deve ser um número inteiro de horas.')
    .min(1, 'Meta mínima é de 1 hora.')
    .max(72, 'Meta máxima é de 72 horas.'),
  started_at: z.string().trim().min(1).optional(),
});

const endFastingSchema = z
  .object({
    ended_at: z.string().trim().min(1).optional(),
  })
  .optional();

const upsertWaterSchema = z.object({
  water_ml: z
    .number({ required_error: 'Quantidade de água é obrigatória.' })
    .int('Quantidade de água deve ser um número inteiro em ml.')
    .min(0, 'Quantidade de água não pode ser negativa.')
    .max(20000, 'Quantidade de água excede o limite diário.'),
  water_goal_ml: z
    .number()
    .int('Meta diária deve ser um número inteiro em ml.')
    .min(250, 'Meta mínima é de 250 ml.')
    .max(20000, 'Meta máxima é de 20000 ml.')
    .optional(),
});

const upsertSleepSchema = z.object({
  sleep_minutes: z
    .number({ required_error: 'Duração do sono é obrigatória.' })
    .int('Duração do sono deve ser um número inteiro em minutos.')
    .min(0, 'Duração do sono não pode ser negativa.')
    .max(1440, 'Duração do sono excede 24 horas.'),
  sleep_goal_minutes: z
    .number()
    .int('Meta de sono deve ser um número inteiro em minutos.')
    .min(60, 'Meta mínima é de 1 hora.')
    .max(1440, 'Meta máxima é de 24 horas.')
    .optional(),
});

const listSleepQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional(),
});

const createMedicationSchema = z.object({
  name: z
    .string({ required_error: 'Nome do medicamento é obrigatório.' })
    .trim()
    .min(1, 'Nome do medicamento é obrigatório.')
    .max(120, 'Nome deve ter no máximo 120 caracteres.'),
  dosage: z
    .string()
    .trim()
    .max(80, 'Dosagem deve ter no máximo 80 caracteres.')
    .nullable()
    .optional(),
  schedule_time: z
    .string()
    .trim()
    .max(40, 'Horário deve ter no máximo 40 caracteres.')
    .nullable()
    .optional(),
});

const updateMedicationSchema = z.object({
  name: z.string().trim().min(1, 'Nome não pode ser vazio.').max(120).optional(),
  dosage: z.string().trim().max(80).nullable().optional(),
  schedule_time: z.string().trim().max(40).nullable().optional(),
  active: z.boolean().optional(),
});

const upsertMedicationLogSchema = z.object({
  taken: z.boolean({ required_error: 'Status "taken" é obrigatório.' }),
});

const listMedsQuerySchema = z.object({
  date: z.string().optional(),
});

const upsertWorkoutScheduleSchema = z.object({
  enabled: z.boolean().optional(),
  days_mask: z
    .number({ required_error: 'Selecione os dias da semana.' })
    .int('Dias da semana inválidos.')
    .min(0, 'Dias da semana inválidos.')
    .max(127, 'Dias da semana inválidos.'),
  scheduled_time: z
    .string({ required_error: 'Horário do treino é obrigatório.' })
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Informe o horário no formato HH:MM.'),
  day_splits: z.record(z.string(), z.string().max(100)).optional(),
  sync_habit: z.boolean().optional(),
  linked_habit_id: z.string().uuid('ID de hábito inválido.').nullable().optional(),
  habit_title: z.string().trim().min(1).max(80).optional(),
});

const bodyPhotoDataUrlSchema = z
  .string()
  .max(200_000, 'Foto excede o limite permitido.')
  .regex(
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
    'Formato de imagem inválido. Envie PNG, JPEG ou WebP.'
  );

const upsertBodyProfileSchema = z.object({
  height_cm: z.number().int().min(80).max(250).nullable().optional(),
  target_weight_kg: z.number().min(25).max(350).nullable().optional(),
  goal_type: z.enum(['lose', 'gain', 'maintain']).optional(),
  body_frame: z.enum(['masculine', 'feminine', 'neutral']).optional(),
});

const createBodyLogSchema = z.object({
  recorded_date: z.string().trim().min(1, 'Data é obrigatória.'),
  weight_kg: z.number().min(25, 'Peso mínimo 25 kg.').max(350, 'Peso máximo 350 kg.'),
  body_fat_pct: z.number().min(2).max(70).nullable().optional(),
  waist_cm: z.number().min(30).max(250).nullable().optional(),
  chest_cm: z.number().min(40).max(250).nullable().optional(),
  arm_cm: z.number().min(15).max(90).nullable().optional(),
  photo_url: bodyPhotoDataUrlSchema.nullable().optional(),
  notes: z.string().trim().max(400).nullable().optional(),
});

export async function wellnessRoutes(app: FastifyInstance): Promise<void> {
  // Workouts
  app.get(
    '/wellness/workouts/image-search',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const parsed = imageSearchQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Termo de busca inválido.',
        });
      }
      const results = await searchWorkoutImages(parsed.data.q);
      return reply.code(200).send({ results });
    }
  );

  app.get(
    '/wellness/workouts',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const workouts = await listWorkouts(request.userId);
      return reply.code(200).send({ workouts });
    }
  );

  app.patch(
    '/wellness/workouts/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de treino inválido.',
        });
      }
      const parsed = updateWorkoutSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de treino inválidos.',
        });
      }

      try {
        const workout = await updateWorkout(idParsed.data, request.userId, parsed.data);
        return reply.code(200).send({ workout });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/workouts',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createWorkoutSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de treino inválidos.',
        });
      }

      try {
        const workout = await createWorkout(request.userId, parsed.data);
        return reply.code(201).send({ workout });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/workouts/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de treino inválido.',
        });
      }

      try {
        await deleteWorkout(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Fasting
  app.get('/wellness/fasting', { preHandler: [authenticate] }, async (request, reply) => {
    const sessions = await listFastingSessions(request.userId);
    return reply.code(200).send({ sessions });
  });

  app.post(
    '/wellness/fasting',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = startFastingSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de jejum inválidos.',
        });
      }

      try {
        const session = await startFastingSession(request.userId, parsed.data);
        return reply.code(201).send({ session });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/fasting/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de jejum inválido.',
        });
      }

      const parsed = endFastingSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de encerramento inválidos.',
        });
      }

      try {
        const session = await endFastingSession(
          idParsed.data,
          request.userId,
          parsed.data ?? {}
        );
        return reply.code(200).send({ session });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/fasting/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de jejum inválido.',
        });
      }

      try {
        await deleteFastingSession(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Hydration
  app.get(
    '/wellness/water/:date',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { date } = request.params as { date: string };
      try {
        const log = await getWaterLog(request.userId, date);
        return reply.code(200).send({ log });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/water/:date',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { date } = request.params as { date: string };
      const parsed = upsertWaterSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de hidratação inválidos.',
        });
      }

      try {
        const log = await upsertWaterLog(request.userId, date, parsed.data);
        return reply.code(200).send({ log });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Sleep tracking
  app.get('/wellness/sleep', { preHandler: [authenticate] }, async (request, reply) => {
    const query = listSleepQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        message: 'Parâmetro "days" inválido.',
      });
    }
    const logs = await listSleepLogs(request.userId, query.data.days ?? 14);
    return reply.code(200).send({ logs });
  });

  app.put(
    '/wellness/sleep/:date',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { date } = request.params as { date: string };
      const parsed = upsertSleepSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de sono inválidos.',
        });
      }

      try {
        const log = await upsertSleepLog(request.userId, date, parsed.data);
        return reply.code(200).send({ log });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Medications
  app.get(
    '/wellness/medications',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const query = listMedsQuerySchema.safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Parâmetros inválidos.',
        });
      }

      try {
        const data = await listMedicationsWithLogs(request.userId, query.data.date);
        return reply.code(200).send(data);
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/medications',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createMedicationSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados do medicamento inválidos.',
        });
      }

      const medication = await createMedication(request.userId, parsed.data);
      return reply.code(201).send({ medication });
    }
  );

  app.patch(
    '/wellness/medications/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de medicamento inválido.',
        });
      }

      const parsed = updateMedicationSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      try {
        const medication = await updateMedication(
          idParsed.data,
          request.userId,
          parsed.data
        );
        return reply.code(200).send({ medication });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/medications/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de medicamento inválido.',
        });
      }

      try {
        await deleteMedication(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/medications/:id/logs/:date',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id, date } = request.params as { id: string; date: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de medicamento inválido.',
        });
      }

      const parsed = upsertMedicationLogSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }

      try {
        const log = await upsertMedicationLog(
          idParsed.data,
          request.userId,
          date,
          parsed.data.taken
        );
        return reply.code(200).send({ log });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Workout schedule (days, time & optional habit link)
  app.get(
    '/wellness/workout-schedule',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const schedule = await getWorkoutSchedule(request.userId);
      return reply.code(200).send({ schedule });
    }
  );

  app.put(
    '/wellness/workout-schedule',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = upsertWorkoutScheduleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados da agenda inválidos.',
        });
      }

      try {
        const schedule = await upsertWorkoutSchedule(request.userId, parsed.data);
        return reply.code(200).send({ schedule });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
          return reply.code(error.statusCode).send({
            error: error.name,
            message: error.message,
          });
        }
        throw error;
      }
    }
  );

  // Body metrics & evolution
  app.get('/wellness/body', { preHandler: [authenticate] }, async (request, reply) => {
    const overview = await getBodyOverview(request.userId);
    return reply.code(200).send(overview);
  });

  app.put(
    '/wellness/body/profile',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = upsertBodyProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message:
            parsed.error.issues[0]?.message ?? 'Dados do perfil corporal inválidos.',
        });
      }
      const profile = await upsertBodyProfile(request.userId, parsed.data);
      return reply.code(200).send({ profile });
    }
  );

  app.post(
    '/wellness/body/logs',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createBodyLogSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message:
            parsed.error.issues[0]?.message ?? 'Dados de registro corporal inválidos.',
        });
      }
      try {
        const log = await createBodyMetricLog(request.userId, parsed.data);
        return reply.code(201).send({ log });
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
    '/wellness/body/logs/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'ID de registro inválido.',
        });
      }
      try {
        await deleteBodyMetricLog(idParsed.data, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WellnessError) {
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
