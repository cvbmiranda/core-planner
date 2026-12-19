import { buildApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';

async function start(): Promise<void> {
  const app = await buildApp();

  const shutdown = async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: env.PORT, host: env.HOST });
}

start().catch((error: unknown) => {
  console.error('Failed to start API server:', error);
  process.exit(1);
});
