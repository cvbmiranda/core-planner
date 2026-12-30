import { defineConfig, devices } from '@playwright/test';

const API_PORT = 3101;
const WEB_PORT = 4173;
const API_URL = `http://127.0.0.1:${API_PORT}`;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgres://coreplanner:coreplanner@127.0.0.1:5432/coreplanner';
const JWT_SECRET =
  process.env.JWT_SECRET || 'e2e-only-ephemeral-jwt-secret-not-for-production-32chars';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: {
    timeout: 8_000,
  },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'node apps/api/dist/server.js',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        DATABASE_URL,
        JWT_SECRET,
        CORS_ORIGIN: WEB_URL,
        APP_BASE_URL: WEB_URL,
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'lax',
        TRUST_PROXY: 'false',
        MAIL_PROVIDER: 'console',
      },
    },
    {
      command: `npm run build --workspace=@core-planner/web && npm run preview --workspace=@core-planner/web -- --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...process.env,
        VITE_API_URL: API_URL,
      },
    },
  ],
});
