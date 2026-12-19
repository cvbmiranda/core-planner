import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');

loadDotenv({ path: rootEnvPath });
loadDotenv();

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  DATABASE_URL: requireEnv('DATABASE_URL'),
  JWT_SECRET: requireEnv('JWT_SECRET'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN?.trim() || '7d',
  PORT: Number(process.env.PORT ?? 3001),
  HOST: process.env.HOST?.trim() || '0.0.0.0',
  CORS_ORIGIN: process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173',
} as const;
