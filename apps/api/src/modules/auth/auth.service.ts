import {
  randomBytes,
  scrypt as scryptCallback,
  scryptSync,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import jwt from 'jsonwebtoken';
import type {
  AuthResponse,
  LoginRequest,
  PlanTier,
  RegisterRequest,
  User,
} from '@core-planner/shared-types';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';
import {
  sendEmailVerificationEmail,
  sendPasswordResetEmail,
} from '../mail/mail.service.js';
import {
  createEmailActionToken,
  hashEmailActionToken,
} from './email-actions.repository.js';
import {
  createRefreshTokenSession,
  revokeAllUserRefreshTokens,
  revokeRefreshTokenByRaw,
  rotateRefreshToken,
} from './refresh.repository.js';

const KEY_LENGTH = 64;

/**
 * OWASP Password Storage Cheat Sheet (scrypt fallback recommendation):
 * N = 2^17 (131072), r = 8, p = 1.
 * Node.js crypto.scrypt requires maxmem > 128 * N * r (default maxmem is 32 MiB).
 */
export const CURRENT_SCRYPT_PARAMS = {
  N: 131072,
  r: 8,
  p: 1,
} as const;

const LEGACY_SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
} as const;

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  plan_tier: PlanTier;
  token_version: number;
  email_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface AuthSessionResult extends AuthResponse {
  refreshToken: string;
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

function buildScryptOptions(N: number, r: number, p: number): ScryptOptions {
  return {
    N,
    r,
    p,
    maxmem: 256 * N * r,
  };
}

function formatScryptHash(
  N: number,
  r: number,
  p: number,
  saltHex: string,
  hashHex: string
): string {
  return `$scrypt$N=${N},r=${r},p=${p}$${saltHex}$${hashHex}`;
}

export async function hashPassword(password: string): Promise<string> {
  const { N, r, p } = CURRENT_SCRYPT_PARAMS;
  const salt = randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(
    password,
    salt,
    KEY_LENGTH,
    buildScryptOptions(N, r, p)
  );
  return formatScryptHash(N, r, p, salt, derivedKey.toString('hex'));
}

// Precomputed dummy hash with current OWASP parameters to equalize timing when email does not exist
const DUMMY_PASSWORD_HASH: string = (() => {
  const { N, r, p } = CURRENT_SCRYPT_PARAMS;
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(
    'core-planner-timing-dummy-password',
    salt,
    KEY_LENGTH,
    buildScryptOptions(N, r, p)
  );
  return formatScryptHash(N, r, p, salt, derived.toString('hex'));
})();

const VERSIONED_SCRYPT_REGEX =
  /^\$scrypt\$N=(\d+),r=(\d+),p=(\d+)\$([0-9a-f]+)\$([0-9a-f]+)$/i;

interface VerifyResult {
  valid: boolean;
  needsRehash: boolean;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<VerifyResult> {
  const versionedMatch = VERSIONED_SCRYPT_REGEX.exec(storedHash);
  if (versionedMatch) {
    const N = Number(versionedMatch[1]);
    const r = Number(versionedMatch[2]);
    const p = Number(versionedMatch[3]);
    const salt = versionedMatch[4];
    const keyHex = versionedMatch[5];

    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
      return { valid: false, needsRehash: false };
    }

    const keyBuffer = Buffer.from(keyHex, 'hex');
    const derivedKey = await scryptAsync(
      password,
      salt,
      keyBuffer.length,
      buildScryptOptions(N, r, p)
    );

    const valid =
      keyBuffer.length === derivedKey.length && timingSafeEqual(keyBuffer, derivedKey);
    const needsRehash =
      valid &&
      (N !== CURRENT_SCRYPT_PARAMS.N ||
        r !== CURRENT_SCRYPT_PARAMS.r ||
        p !== CURRENT_SCRYPT_PARAMS.p);

    return { valid, needsRehash };
  }

  // Legacy format: "<saltHex>:<hashHex>" with Node default scrypt params (N=16384, r=8, p=1)
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) {
    return { valid: false, needsRehash: false };
  }

  const keyBuffer = Buffer.from(keyHex, 'hex');
  const { N, r, p } = LEGACY_SCRYPT_PARAMS;
  const derivedKey = await scryptAsync(
    password,
    salt,
    keyBuffer.length,
    buildScryptOptions(N, r, p)
  );

  const valid =
    keyBuffer.length === derivedKey.length && timingSafeEqual(keyBuffer, derivedKey);
  return { valid, needsRehash: valid };
}

function toPublicUser(row: Omit<UserRow, 'password_hash' | 'token_version'>): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan_tier: row.plan_tier,
    emailVerified: row.email_verified_at !== null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function signAccessToken(userId: string, tokenVersion: number): string {
  return jwt.sign({ sub: userId, tv: tokenVersion }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function registerUser(
  input: RegisterRequest,
  userAgent?: string | null
): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.name.trim();
  const passwordHash = await hashPassword(input.password);

  try {
    const result = await pool.query<Omit<UserRow, 'password_hash'>>(
      `INSERT INTO users (email, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, plan_tier, token_version, email_verified_at, created_at, updated_at`,
      [normalizedEmail, trimmedName, passwordHash]
    );

    const row = result.rows[0];
    const user = toPublicUser(row);
    const token = signAccessToken(user.id, Number(row.token_version));
    const { rawToken: refreshToken } = await createRefreshTokenSession(
      user.id,
      env.REFRESH_TOKEN_TTL_DAYS,
      userAgent
    );

    // Best-effort initial verification email (never blocks account creation)
    try {
      const { rawToken: verifyToken } = await createEmailActionToken(
        user.id,
        'email_verification',
        EMAIL_VERIFICATION_TTL_MINUTES
      );
      await sendEmailVerificationEmail(user.email, user.name, verifyToken);
    } catch {
      // Non-fatal: user can request verification resend in Account
    }

    return { token, user, refreshToken };
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw new AuthError(409, 'Já existe uma conta cadastrada com este e-mail.');
    }
    throw error;
  }
}

export async function loginUser(
  input: LoginRequest,
  userAgent?: string | null
): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const result = await pool.query<UserRow>(
    `SELECT id, email, name, password_hash, plan_tier, token_version, email_verified_at, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  const row = result.rows[0];
  if (!row) {
    // Perform dummy verification to prevent user enumeration via response timing
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw new AuthError(401, 'E-mail ou senha inválidos.');
  }

  const { valid, needsRehash } = await verifyPassword(input.password, row.password_hash);
  if (!valid) {
    throw new AuthError(401, 'E-mail ou senha inválidos.');
  }

  if (needsRehash) {
    const upgradedHash = await hashPassword(input.password);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
      upgradedHash,
      row.id,
    ]);
  }

  const user = toPublicUser(row);
  const token = signAccessToken(user.id, Number(row.token_version));
  const { rawToken: refreshToken } = await createRefreshTokenSession(
    user.id,
    env.REFRESH_TOKEN_TTL_DAYS,
    userAgent
  );

  return { token, user, refreshToken };
}

export async function refreshUserSession(
  rawRefreshToken: string,
  userAgent?: string | null
): Promise<AuthSessionResult> {
  const rotated = await rotateRefreshToken(
    rawRefreshToken,
    env.REFRESH_TOKEN_TTL_DAYS,
    userAgent
  );

  if (rotated.status !== 'ok') {
    throw new AuthError(401, 'Sessão inválida ou expirada.');
  }

  const user = toPublicUser(rotated.user);
  const token = signAccessToken(user.id, rotated.user.token_version);

  return {
    token,
    user,
    refreshToken: rotated.rawToken,
  };
}

export async function logoutUserSession(rawRefreshToken?: string): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }
  await revokeRefreshTokenByRaw(rawRefreshToken);
}

export async function logoutAllUserSessions(userId: string): Promise<void> {
  await pool.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [
    userId,
  ]);
  await revokeAllUserRefreshTokens(userId);
}

export async function verifyCurrentPasswordForUser(
  userId: string,
  password: string
): Promise<void> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AuthError(401, 'Sessão inválida ou expirada.');
  }

  const { valid } = await verifyPassword(password, row.password_hash);
  if (!valid) {
    throw new AuthError(401, 'Senha atual incorreta.');
  }
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  userAgent?: string | null
): Promise<{ token: string; refreshToken: string }> {
  await verifyCurrentPasswordForUser(userId, currentPassword);

  const newHash = await hashPassword(newPassword);
  const client = await pool.connect();

  let newTokenVersion: number;
  try {
    await client.query('BEGIN');

    const updated = await client.query<{ token_version: number }>(
      `UPDATE users
       SET password_hash = $1, token_version = token_version + 1
       WHERE id = $2
       RETURNING token_version`,
      [newHash, userId]
    );

    if (!updated.rows[0]) {
      await client.query('ROLLBACK');
      throw new AuthError(401, 'Sessão inválida ou expirada.');
    }

    newTokenVersion = Number(updated.rows[0].token_version);

    // Revoke all previous refresh sessions across devices
    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  // Issue a brand new session family for the current caller
  const { rawToken: refreshToken } = await createRefreshTokenSession(
    userId,
    env.REFRESH_TOKEN_TTL_DAYS,
    userAgent
  );
  const token = signAccessToken(userId, newTokenVersion);

  return { token, refreshToken };
}

const PASSWORD_RESET_TTL_MINUTES = 30;
const EMAIL_VERIFICATION_TTL_MINUTES = 24 * 60;

interface EmailActionTokenRow {
  id: string;
  user_id: string;
  expires_at: Date;
  used_at: Date | null;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await pool.query<{ id: string; email: string; name: string }>(
    `SELECT id, email, name
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  const user = result.rows[0];
  if (!user) {
    return;
  }

  const { rawToken } = await createEmailActionToken(
    user.id,
    'password_reset',
    PASSWORD_RESET_TTL_MINUTES
  );
  await sendPasswordResetEmail(user.email, user.name, rawToken);
}

export async function resetPasswordWithToken(
  rawToken: string,
  newPassword: string
): Promise<void> {
  const tokenHash = hashEmailActionToken(rawToken);
  const newHash = await hashPassword(newPassword);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const tokenRes = await client.query<EmailActionTokenRow>(
      `SELECT id, user_id, expires_at, used_at
       FROM email_action_tokens
       WHERE token_hash = $1 AND type = 'password_reset'
       FOR UPDATE`,
      [tokenHash]
    );

    const tokenRow = tokenRes.rows[0];
    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      tokenRow.expires_at.getTime() <= Date.now()
    ) {
      await client.query('ROLLBACK');
      throw new AuthError(400, 'Link de redefinição inválido ou expirado.');
    }

    await client.query(
      `UPDATE email_action_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND type = 'password_reset' AND used_at IS NULL`,
      [tokenRow.user_id]
    );

    const updatedUser = await client.query<{ id: string }>(
      `UPDATE users
       SET password_hash = $1, token_version = token_version + 1
       WHERE id = $2
       RETURNING id`,
      [newHash, tokenRow.user_id]
    );

    if (!updatedUser.rows[0]) {
      await client.query('ROLLBACK');
      throw new AuthError(400, 'Link de redefinição inválido ou expirado.');
    }

    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [tokenRow.user_id]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function verifyEmailWithToken(rawToken: string): Promise<void> {
  const tokenHash = hashEmailActionToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const tokenRes = await client.query<EmailActionTokenRow>(
      `SELECT id, user_id, expires_at, used_at
       FROM email_action_tokens
       WHERE token_hash = $1 AND type = 'email_verification'
       FOR UPDATE`,
      [tokenHash]
    );

    const tokenRow = tokenRes.rows[0];
    if (
      !tokenRow ||
      tokenRow.used_at !== null ||
      tokenRow.expires_at.getTime() <= Date.now()
    ) {
      await client.query('ROLLBACK');
      throw new AuthError(400, 'Link de verificação inválido ou expirado.');
    }

    await client.query(
      `UPDATE email_action_tokens
       SET used_at = NOW()
       WHERE user_id = $1 AND type = 'email_verification' AND used_at IS NULL`,
      [tokenRow.user_id]
    );

    await client.query(
      `UPDATE users
       SET email_verified_at = COALESCE(email_verified_at, NOW())
       WHERE id = $1`,
      [tokenRow.user_id]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function resendEmailVerification(
  userId: string
): Promise<{ alreadyVerified: boolean }> {
  const result = await pool.query<{
    id: string;
    email: string;
    name: string;
    email_verified_at: Date | null;
  }>(
    `SELECT id, email, name, email_verified_at
     FROM users
     WHERE id = $1`,
    [userId]
  );

  const user = result.rows[0];
  if (!user) {
    throw new AuthError(401, 'Sessão inválida ou expirada.');
  }

  if (user.email_verified_at !== null) {
    return { alreadyVerified: true };
  }

  const { rawToken } = await createEmailActionToken(
    user.id,
    'email_verification',
    EMAIL_VERIFICATION_TTL_MINUTES
  );
  await sendEmailVerificationEmail(user.email, user.name, rawToken);
  return { alreadyVerified: false };
}
