import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import { isValidCalendarDate } from '../habits/habits.service.js';
import {
  createLanguageEntryForUser,
  createLanguageProfileForUser,
  createSpiritualityEntryForUser,
  deleteLanguageEntryForUser,
  deleteLanguageProfileForUser,
  deleteSpiritualityEntryForUser,
  findLanguageEntriesByUser,
  findLanguageProfilesByUser,
  findSpiritualityEntriesByUser,
  getDailyPassageForDate,
  getSpiritualitySettingsForUser,
  updateLanguageProfileForUser,
  upsertSpiritualitySettingsForUser,
} from './lifestyle.repository.js';
import { translateText } from './translate.service.js';

const uuidSchema = z.string().uuid('ID inválido.');

const createProfileSchema = z.object({
  language_name: z.string().trim().min(1, 'Idioma é obrigatório.').max(60),
  level: z.string().trim().min(1).max(20).optional(),
  daily_goal_minutes: z.number().int().min(5).max(600).optional(),
});

const updateProfileSchema = z.object({
  language_name: z.string().trim().min(1).max(60).optional(),
  level: z.string().trim().min(1).max(20).optional(),
  daily_goal_minutes: z.number().int().min(5).max(600).optional(),
});

const translateSchema = z.object({
  text: z
    .string({ required_error: 'Informe o texto para traduzir.' })
    .trim()
    .min(1, 'Informe o texto para traduzir.')
    .max(500, 'Texto deve ter no máximo 500 caracteres.'),
  source_lang: z.string().trim().min(2).max(10),
  target_lang: z.string().trim().min(2).max(10),
});

const createEntrySchema = z.object({
  profile_id: uuidSchema,
  kind: z.enum(['practice', 'vocab', 'note']),
  entry_date: z.string().trim().min(1),
  minutes: z.number().int().min(0).max(1440).optional(),
  term: z.string().trim().max(120).nullable().optional(),
  translation: z.string().trim().max(160).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const traditionSchema = z.enum([
  'christian',
  'islamic',
  'jewish',
  'buddhist',
  'spiritist',
  'stoic',
  'universal',
]);

const updateSpiritualitySettingsSchema = z.object({
  tradition: traditionSchema,
  focus_theme: z.string().trim().max(80).nullable().optional(),
  preferred_time: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horário inválido (use HH:MM).')
    .nullable()
    .optional(),
});

const createSpiritualityEntrySchema = z.object({
  entry_date: z.string().trim().min(1),
  reference: z.string().trim().min(1, 'Referência é obrigatória.').max(120),
  passage: z.string().trim().min(1, 'Trecho é obrigatório.').max(600),
  reflection: z.string().trim().max(1200).nullable().optional(),
  intention: z.string().trim().max(600).nullable().optional(),
  action_step: z.string().trim().max(400).nullable().optional(),
});

export async function lifestyleRoutes(app: FastifyInstance): Promise<void> {
  // Languages
  app.get(
    '/languages/profiles',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const profiles = await findLanguageProfilesByUser(request.userId);
      return reply.code(200).send({ profiles });
    }
  );

  app.post(
    '/languages/profiles',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de idioma inválidos.',
        });
      }
      const profile = await createLanguageProfileForUser(request.userId, parsed.data);
      return reply.code(201).send({ profile });
    }
  );

  app.patch(
    '/languages/profiles/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const parsed = updateProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de idioma inválidos.',
        });
      }
      const profile = await updateLanguageProfileForUser(
        idParsed.data,
        request.userId,
        parsed.data
      );
      if (!profile) {
        return reply
          .code(404)
          .send({ error: 'NotFound', message: 'Idioma não encontrado.' });
      }
      return reply.code(200).send({ profile });
    }
  );

  app.post(
    '/languages/translate',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = translateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados de tradução inválidos.',
        });
      }
      try {
        const result = await translateText(
          parsed.data.text,
          parsed.data.source_lang,
          parsed.data.target_lang
        );
        return reply.code(200).send(result);
      } catch (error: unknown) {
        return reply.code(502).send({
          error: 'TranslationUnavailable',
          message:
            error instanceof Error
              ? error.message
              : 'Não foi possível traduzir no momento.',
        });
      }
    }
  );

  app.delete(
    '/languages/profiles/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const deleted = await deleteLanguageProfileForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply
          .code(404)
          .send({ error: 'NotFound', message: 'Idioma não encontrado.' });
      }
      return reply.code(204).send();
    }
  );

  app.get(
    '/languages/entries',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { profileId } = request.query as { profileId?: string };
      if (profileId && !uuidSchema.safeParse(profileId).success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'profileId inválido.' });
      }
      const entries = await findLanguageEntriesByUser(request.userId, profileId);
      return reply.code(200).send({ entries });
    }
  );

  app.post(
    '/languages/entries',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createEntrySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }
      if (!isValidCalendarDate(parsed.data.entry_date)) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Data inválida. Use YYYY-MM-DD.',
        });
      }

      const entry = await createLanguageEntryForUser(request.userId, parsed.data);
      if (!entry) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Perfil de idioma não encontrado.',
        });
      }
      return reply.code(201).send({ entry });
    }
  );

  app.delete(
    '/languages/entries/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const deleted = await deleteLanguageEntryForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply
          .code(404)
          .send({ error: 'NotFound', message: 'Registro não encontrado.' });
      }
      return reply.code(204).send();
    }
  );

  // Spirituality
  app.get(
    '/spirituality/settings',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const settings = await getSpiritualitySettingsForUser(request.userId);
      return reply.code(200).send({ settings });
    }
  );

  app.put(
    '/spirituality/settings',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = updateSpiritualitySettingsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Tradição espiritual inválida.',
        });
      }
      const settings = await upsertSpiritualitySettingsForUser(
        request.userId,
        parsed.data
      );
      return reply.code(200).send({ settings });
    }
  );

  app.get(
    '/spirituality/daily',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { date } = request.query as { date?: string };
      const dateKey = date?.trim() || new Date().toISOString().slice(0, 10);
      if (!isValidCalendarDate(dateKey)) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Data inválida. Use YYYY-MM-DD.',
        });
      }
      const settings = await getSpiritualitySettingsForUser(request.userId);
      const daily = getDailyPassageForDate(dateKey, settings.tradition);
      return reply.code(200).send({ daily });
    }
  );

  app.get(
    '/spirituality/entries',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const entries = await findSpiritualityEntriesByUser(request.userId);
      return reply.code(200).send({ entries });
    }
  );

  app.post(
    '/spirituality/entries',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createSpiritualityEntrySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
        });
      }
      if (!isValidCalendarDate(parsed.data.entry_date)) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Data inválida. Use YYYY-MM-DD.',
        });
      }
      const entry = await createSpiritualityEntryForUser(request.userId, parsed.data);
      return reply.code(201).send({ entry });
    }
  );

  app.delete(
    '/spirituality/entries/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const deleted = await deleteSpiritualityEntryForUser(idParsed.data, request.userId);
      if (!deleted) {
        return reply
          .code(404)
          .send({ error: 'NotFound', message: 'Registro não encontrado.' });
      }
      return reply.code(204).send();
    }
  );
}
