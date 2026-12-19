import Fastify from 'fastify';
import cors from '@fastify/cors';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { accountRoutes } from './modules/account/account.routes.js';
import { habitsRoutes } from './modules/habits/habits.routes.js';
import { financeRoutes } from './modules/finance/finance.routes.js';
import { shoppingRoutes } from './modules/shopping/shopping.routes.js';
import { readingRoutes } from './modules/reading/reading.routes.js';
import { mealsRoutes } from './modules/meals/meals.routes.js';
import { personalRoutes } from './modules/personal/personal.routes.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
  });

  app.get('/health', async () => ({ status: 'ok' }));

  await app.register(authRoutes);
  await app.register(accountRoutes);
  await app.register(habitsRoutes);
  await app.register(financeRoutes);
  await app.register(shoppingRoutes);
  await app.register(readingRoutes);
  await app.register(mealsRoutes);
  await app.register(personalRoutes);

  return app;
}
