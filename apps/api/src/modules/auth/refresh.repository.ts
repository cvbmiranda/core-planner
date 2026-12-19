import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { PlanTier } from '@core-planner/shared-types';
import { pool } from '../../db/pool.js';

export interface RefreshTokenUserRow {
  id: string;
  email: string;
  name: string;
  plan_tier: PlanTier;
  token_version: number;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface RefreshTokenRow {
  id: string;
  user_id: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
}

export function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

function computeExpiryDate(ttlDays: number): Date {
  return new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
}

export async function createRefreshTokenSession(
  userId: string,
  ttlDays: number,
  userAgent?: string | null,
  familyId: string = randomUUID()
): Promise<{ rawToken: string; familyId: string; expiresAt: Date }> {
  const rawToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(rawToken);
  const expiresAt = computeExpiryDate(ttlDays);

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, user_agent)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, familyId, expiresAt, userAgent?.slice(0, 512) ?? null]
  );

  return { rawToken, familyId, expiresAt };
}

export type RotateRefreshResult =
  | {
      status: 'ok';
      rawToken: string;
      familyId: string;
      expiresAt: Date;
      user: RefreshTokenUserRow;
    }
  | { status: 'invalid' }
  | { status: 'expired' }
  | { status: 'reused'; userId: string; familyId: string };

export async function rotateRefreshToken(
  rawToken: string,
  ttlDays: number,
  userAgent?: string | null
): Promise<RotateRefreshResult> {
  const tokenHash = hashRefreshToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const found = await client.query<RefreshTokenRow>(
      `SELECT id, user_id, family_id, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );

    const row = found.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return { status: 'invalid' };
    }

    // Reuse detection: token was already rotated/revoked -> revoke entire session family
    if (row.revoked_at !== null) {
      await client.query(
        `UPDATE refresh_tokens
         SET revoked_at = NOW()
         WHERE family_id = $1 AND revoked_at IS NULL`,
        [row.family_id]
      );
      await client.query('COMMIT');
      return { status: 'reused', userId: row.user_id, familyId: row.family_id };
    }

    if (row.expires_at.getTime() <= Date.now()) {
      await client.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [
        row.id,
      ]);
      await client.query('COMMIT');
      return { status: 'expired' };
    }

    const userRes = await client.query<RefreshTokenUserRow>(
      `SELECT id, email, name, plan_tier, token_version, email_verified_at, created_at, updated_at
       FROM users
       WHERE id = $1`,
      [row.user_id]
    );

    const user = userRes.rows[0];
    if (!user) {
      await client.query('ROLLBACK');
      return { status: 'invalid' };
    }

    await client.query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [
      row.id,
    ]);

    const nextRawToken = generateOpaqueRefreshToken();
    const nextTokenHash = hashRefreshToken(nextRawToken);
    const nextExpiresAt = computeExpiryDate(ttlDays);

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        row.user_id,
        nextTokenHash,
        row.family_id,
        nextExpiresAt,
        userAgent?.slice(0, 512) ?? null,
      ]
    );

    await client.query('COMMIT');

    return {
      status: 'ok',
      rawToken: nextRawToken,
      familyId: row.family_id,
      expiresAt: nextExpiresAt,
      user: {
        ...user,
        token_version: Number(user.token_version),
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function revokeRefreshTokenByRaw(rawToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawToken);
  await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<void> {
  await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
}
