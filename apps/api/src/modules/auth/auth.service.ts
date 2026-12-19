import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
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

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  plan_tier: PlanTier;
  created_at: Date;
  updated_at: Date;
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

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) {
    return false;
  }
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  if (keyBuffer.length !== derivedKey.length) {
    return false;
  }
  return timingSafeEqual(keyBuffer, derivedKey);
}

function toPublicUser(row: Omit<UserRow, 'password_hash'>): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan_tier: row.plan_tier,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export async function registerUser(input: RegisterRequest): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const trimmedName = input.name.trim();
  const passwordHash = await hashPassword(input.password);

  try {
    const result = await pool.query<Omit<UserRow, 'password_hash'>>(
      `INSERT INTO users (email, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, plan_tier, created_at, updated_at`,
      [normalizedEmail, trimmedName, passwordHash]
    );

    const user = toPublicUser(result.rows[0]);
    const token = signAccessToken(user.id);

    return { token, user };
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === '23505'
    ) {
      throw new AuthError(409, 'An account with this email already exists.');
    }
    throw error;
  }
}

export async function loginUser(input: LoginRequest): Promise<AuthResponse> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const result = await pool.query<UserRow>(
    `SELECT id, email, name, password_hash, plan_tier, created_at, updated_at
     FROM users
     WHERE email = $1`,
    [normalizedEmail]
  );

  const row = result.rows[0];
  if (!row) {
    throw new AuthError(401, 'Invalid email or password.');
  }

  const valid = await verifyPassword(input.password, row.password_hash);
  if (!valid) {
    throw new AuthError(401, 'Invalid email or password.');
  }

  const user = toPublicUser(row);
  const token = signAccessToken(user.id);

  return { token, user };
}
