import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');

loadDotenv({ path: rootEnvPath });
loadDotenv();

const DEFAULT_DEV_DB_PASSWORD = 'coreplanner';

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseTrustProxy(
  raw?: string
): boolean | string | string[] | ((address: string, hop: number) => boolean) {
  const value = raw?.trim();
  if (!value || value.toLowerCase() === 'false') {
    return false;
  }
  if (value.toLowerCase() === 'true') {
    return true;
  }
  if (/^\d+$/.test(value)) {
    const maxHops = Number(value);
    return (_address: string, hop: number) => hop <= maxHops;
  }
  if (value.includes(',')) {
    return value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return value;
}

function validateDatabaseUrlForEnv(databaseUrl: string, nodeEnv: string): string {
  if (nodeEnv === 'production') {
    let password: string;
    try {
      password = decodeURIComponent(new URL(databaseUrl).password);
    } catch {
      throw new Error('Invalid DATABASE_URL format.');
    }
    if (!password || password === DEFAULT_DEV_DB_PASSWORD) {
      throw new Error(
        'Refusing to start in production: DATABASE_URL must not use the default development password.'
      );
    }
  }
  return databaseUrl;
}

function validateCorsOrigin(raw?: string): string {
  const origin = raw?.trim() || 'http://localhost:5173';
  if (origin === '*') {
    throw new Error(
      'Invalid CORS_ORIGIN: wildcard "*" is not allowed when credentials are enabled.'
    );
  }
  return origin;
}

function parseRefreshTtlDays(raw?: string): number {
  if (!raw?.trim()) {
    return 7;
  }
  const days = Number(raw.trim());
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    throw new Error('REFRESH_TOKEN_TTL_DAYS must be an integer between 1 and 90.');
  }
  return days;
}

function parseCookieSecure(raw: string | undefined, nodeEnv: string): boolean {
  const value = raw?.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  return nodeEnv === 'production';
}

function parseCookieSameSite(raw?: string): 'lax' | 'strict' | 'none' {
  const value = (raw?.trim().toLowerCase() || 'lax') as string;
  if (value === 'lax' || value === 'strict' || value === 'none') {
    return value;
  }
  throw new Error('COOKIE_SAME_SITE must be one of: lax, strict, none.');
}

function parseMailProvider(raw?: string): 'console' | 'resend' {
  const value = (raw?.trim().toLowerCase() || 'console') as string;
  if (value === 'console' || value === 'resend') {
    return value;
  }
  throw new Error('MAIL_PROVIDER must be one of: console, resend.');
}

const nodeEnv = process.env.NODE_ENV?.trim() || 'development';
const databaseUrl = validateDatabaseUrlForEnv(requireEnv('DATABASE_URL'), nodeEnv);
const cookieSecure = parseCookieSecure(process.env.COOKIE_SECURE, nodeEnv);
const cookieSameSite = parseCookieSameSite(process.env.COOKIE_SAME_SITE);
const corsOrigin = validateCorsOrigin(process.env.CORS_ORIGIN);
const mailProvider = parseMailProvider(process.env.MAIL_PROVIDER);
const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';

if (cookieSameSite === 'none' && !cookieSecure) {
  throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
}

if (mailProvider === 'resend' && !resendApiKey) {
  throw new Error('MAIL_PROVIDER=resend requires RESEND_API_KEY.');
}

export const env = {
  NODE_ENV: nodeEnv,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: requireEnv('JWT_SECRET'),
  ACCESS_TOKEN_EXPIRES_IN: process.env.ACCESS_TOKEN_EXPIRES_IN?.trim() || '15m',
  REFRESH_TOKEN_TTL_DAYS: parseRefreshTtlDays(process.env.REFRESH_TOKEN_TTL_DAYS),
  COOKIE_SECURE: cookieSecure,
  COOKIE_SAME_SITE: cookieSameSite,
  PORT: Number(process.env.PORT ?? 3001),
  HOST: process.env.HOST?.trim() || '0.0.0.0',
  CORS_ORIGIN: corsOrigin,
  APP_BASE_URL: (process.env.APP_BASE_URL?.trim() || corsOrigin).replace(/\/+$/, ''),
  MAIL_PROVIDER: mailProvider,
  MAIL_FROM: process.env.MAIL_FROM?.trim() || 'Core Planner <no-reply@coreplanner.local>',
  RESEND_API_KEY: resendApiKey,
  TRUST_PROXY: parseTrustProxy(process.env.TRUST_PROXY),
  SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID?.trim() || '',
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET?.trim() || '',
  SPOTIFY_REDIRECT_URI: process.env.SPOTIFY_REDIRECT_URI?.trim() || '',
  SPOTIFY_TOKEN_ENCRYPTION_KEY: process.env.SPOTIFY_TOKEN_ENCRYPTION_KEY?.trim() || '',
} as const;
