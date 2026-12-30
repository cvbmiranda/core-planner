import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  ALLOWED_NEWS_TOPICS,
  getNewsFeedForUser,
  getNewsTopicsForUser,
  saveNewsTopicsForUser,
} from './news.service.js';
import {
  buildSpotifyAuthUrl,
  completeSpotifyCallback,
  controlSpotifyPlaybackForUser,
  disconnectSpotifyForUser,
  getSpotifyStatusForUser,
  isSpotifyConfigured,
  SpotifyControlError,
  verifySpotifyOAuthState,
} from './spotify.service.js';
import { getWeatherInfo } from './weather.service.js';

const topicEnum = z.enum(
  ALLOWED_NEWS_TOPICS as [
    'tecnologia',
    'financas',
    'saude',
    'ciencia',
    'esportes',
    'cultura',
    'mundo',
    'negocios',
  ]
);

const updateNewsPrefsSchema = z.object({
  topics: z
    .array(topicEnum)
    .min(1, 'Escolha pelo menos 1 tópico de notícias.')
    .max(8, 'Selecione no máximo 8 tópicos.'),
});

const spotifyControlSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('play'),
    context_uri: z.string().trim().max(120).optional(),
  }),
  z.object({ action: z.literal('pause') }),
  z.object({ action: z.literal('next') }),
  z.object({ action: z.literal('previous') }),
  z.object({ action: z.literal('seek'), position_ms: z.number().int().min(0) }),
  z.object({ action: z.literal('shuffle'), state: z.boolean() }),
  z.object({
    action: z.literal('repeat'),
    state: z.enum(['off', 'track', 'context']),
  }),
]);

export async function integrationsRoutes(app: FastifyInstance): Promise<void> {
  // Spotify
  app.get(
    '/integrations/spotify/status',
    {
      preHandler: [authenticate],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const status = await getSpotifyStatusForUser(request.userId);
      return reply.code(200).send({ spotify: status });
    }
  );

  app.get(
    '/integrations/spotify/auth-url',
    { preHandler: [authenticate] },
    async (request, reply) => {
      if (!isSpotifyConfigured()) {
        return reply.code(503).send({
          error: 'ServiceUnavailable',
          message:
            'Integração Spotify não configurada no servidor (SPOTIFY_CLIENT_ID/SECRET/REDIRECT_URI).',
        });
      }
      const url = buildSpotifyAuthUrl(request.userId);
      return reply.code(200).send({ url });
    }
  );

  app.get('/integrations/spotify/callback', async (request, reply) => {
    const query = request.query as { code?: string; state?: string; error?: string };
    if (query.error || !query.code || !query.state) {
      return reply.redirect(`${env.APP_BASE_URL}/?spotify=error`);
    }

    const userId = verifySpotifyOAuthState(query.state);
    if (!userId) {
      return reply.redirect(`${env.APP_BASE_URL}/?spotify=invalid_state`);
    }

    try {
      await completeSpotifyCallback(userId, query.code);
      return reply.redirect(`${env.APP_BASE_URL}/?spotify=connected`);
    } catch {
      return reply.redirect(`${env.APP_BASE_URL}/?spotify=error`);
    }
  });

  app.delete(
    '/integrations/spotify',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      await disconnectSpotifyForUser(request.userId);
      return reply.code(204).send();
    }
  );

  app.post(
    '/integrations/spotify/control',
    {
      preHandler: [requireCsrfHeader, authenticate],
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = spotifyControlSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: 'Comando de reprodução inválido.',
        });
      }
      try {
        await controlSpotifyPlaybackForUser(request.userId, parsed.data);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof SpotifyControlError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  // News & Trends
  app.get(
    '/integrations/news/preferences',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const topics = await getNewsTopicsForUser(request.userId);
      return reply.code(200).send({ topics });
    }
  );

  app.put(
    '/integrations/news/preferences',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = updateNewsPrefsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Tópicos inválidos.',
        });
      }
      const topics = await saveNewsTopicsForUser(request.userId, parsed.data.topics);
      return reply.code(200).send({ topics });
    }
  );

  app.get(
    '/integrations/news',
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const feed = await getNewsFeedForUser(request.userId);
      return reply.code(200).send({ feed });
    }
  );

  // Weather (Open-Meteo, no API key required)
  app.get(
    '/integrations/weather',
    {
      preHandler: [authenticate],
      config: {
        rateLimit: {
          max: 30,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const query = request.query as { lat?: string; lon?: string; city?: string };
      const latNum = query.lat !== undefined ? Number(query.lat) : undefined;
      const lonNum = query.lon !== undefined ? Number(query.lon) : undefined;
      const validCoords =
        latNum !== undefined &&
        lonNum !== undefined &&
        Number.isFinite(latNum) &&
        Number.isFinite(lonNum) &&
        latNum >= -90 &&
        latNum <= 90 &&
        lonNum >= -180 &&
        lonNum <= 180;

      const weather = await getWeatherInfo({
        lat: validCoords ? latNum : undefined,
        lon: validCoords ? lonNum : undefined,
        city: query.city?.trim().slice(0, 80),
      });
      return reply.code(200).send({ weather });
    }
  );
}
