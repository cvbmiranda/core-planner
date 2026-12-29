import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

/**
 * Deletes only expired refresh tokens (expires_at <= NOW()).
 * Revoked tokens that have not yet expired are intentionally preserved
 * so reuse detection continues to protect active session families.
 * Safe and idempotent to run repeatedly (e.g., via daily cron).
 */
export async function purgeExpiredRefreshTokens(): Promise<number> {
  const result = await pool.query(
    `DELETE FROM refresh_tokens
     WHERE expires_at <= NOW()`
  );
  return result.rowCount ?? 0;
}

const isDirectExecution =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  purgeExpiredRefreshTokens()
    .then((deletedCount) => {
      console.log(`Removed ${deletedCount} expired refresh token(s).`);
    })
    .catch((error: unknown) => {
      console.error('Failed to purge expired refresh tokens:', error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
