import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { accountRoutes } from './modules/account/account.routes.js';
import { habitsRoutes } from './modules/habits/habits.routes.js';
import { focusRoutes } from './modules/focus/focus.routes.js';
import { financeRoutes } from './modules/finance/finance.routes.js';
import { financeImportRoutes } from './modules/finance/finance-import.routes.js';
import { shoppingRoutes } from './modules/shopping/shopping.routes.js';
import { readingRoutes } from './modules/reading/reading.routes.js';
import { mealsRoutes } from './modules/meals/meals.routes.js';
import { wellnessRoutes } from './modules/wellness/wellness.routes.js';
import { personalRoutes } from './modules/personal/personal.routes.js';
import { templatesRoutes } from './modules/templates/templates.routes.js';
import { automationRoutes } from './modules/automation/automation.routes.js';
import { mediaRoutes } from './modules/media/media.routes.js';
import { lifestyleRoutes } from './modules/lifestyle/lifestyle.routes.js';
import { integrationsRoutes } from './modules/integrations/integrations.routes.js';
import { workspacesRoutes } from './modules/workspaces/workspaces.routes.js';

export async function buildApp() {
  const app = Fastify({
    logger: {
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.current_password',
          '*.new_password',
          '*.pin',
          '*.current_pin',
          '*.token',
          '*.refreshToken',
        ],
        censor: '[REDACTED]',
      },
    },
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 1024 * 1024, // 1 MiB payload cap
    requestIdHeader: 'x-request-id',
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      if (typeof incoming === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(incoming)) {
        return incoming;
      }
      return randomUUID();
    },
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Request-Id', request.id);
    return payload;
  });

  app.decorateRequest('userId', '');

  await app.register(cookie);

  await app.register(helmet);

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    maxAge: 600,
  });

  await app.register(rateLimit, {
    global: true,
    max: env.NODE_ENV === 'test' ? 1000 : 400,
    timeWindow: '1 minute',
    allowList: (request) => request.method === 'OPTIONS',
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: 'TooManyRequests',
      message: `Muitas requisições. Tente novamente em ${context.after}.`,
    }),
  });

  app.get('/health', { config: { rateLimit: false } }, async () => ({ status: 'ok' }));

  await app.register(authRoutes);
  await app.register(accountRoutes);
  await app.register(habitsRoutes);
  await app.register(focusRoutes);
  await app.register(financeRoutes);
  await app.register(financeImportRoutes);
  await app.register(shoppingRoutes);
  await app.register(readingRoutes);
  await app.register(mealsRoutes);
  await app.register(wellnessRoutes);
  await app.register(personalRoutes);
  await app.register(templatesRoutes);
  await app.register(automationRoutes);
  await app.register(mediaRoutes);
  await app.register(lifestyleRoutes);
  await app.register(integrationsRoutes);
  await app.register(workspacesRoutes);

  return app;
}
