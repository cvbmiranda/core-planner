import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../../db/pool.js';

export type EmailActionTokenType = 'password_reset' | 'email_verification';

export function hashEmailActionToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateEmailActionToken(): string {
  return randomBytes(32).toString('base64url');
}

export async function createEmailActionToken(
  userId: string,
  type: EmailActionTokenType,
  ttlMinutes: number
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = generateEmailActionToken();
  const tokenHash = hashEmailActionToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Invalidate any previous unused tokens of the same type for this user
    await client.query(
      `UPDATE email_action_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND type = $2 AND used_at IS NULL`,
      [userId, type]
    );

    await client.query(
      `INSERT INTO email_action_tokens (user_id, type, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [userId, type, tokenHash, expiresAt]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  return { rawToken, expiresAt };
}
