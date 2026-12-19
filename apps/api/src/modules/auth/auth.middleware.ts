import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { pool } from '../../db/pool.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
  tv?: number;
}

export const CSRF_HEADER_NAME = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'CorePlanner';

export async function requireCsrfHeader(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const headerValue = request.headers[CSRF_HEADER_NAME];
  if (headerValue !== CSRF_HEADER_VALUE) {
    await reply.code(403).send({
      error: 'Forbidden',
      message: 'Cabeçalho de segurança ausente ou inválido.',
    });
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Token de autenticação ausente ou inválido.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Token de autenticação ausente ou inválido.',
    });
    return;
  }

  let decoded: AccessTokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
    }) as AccessTokenPayload;
  } catch {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Token de autenticação inválido ou expirado.',
    });
    return;
  }

  if (
    typeof decoded.sub !== 'string' ||
    decoded.sub.length === 0 ||
    typeof decoded.tv !== 'number'
  ) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Token de autenticação inválido.',
    });
    return;
  }

  const result = await pool.query<{ token_version: number }>(
    'SELECT token_version FROM users WHERE id = $1',
    [decoded.sub]
  );

  const row = result.rows[0];
  if (!row || Number(row.token_version) !== decoded.tv) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Sessão inválida ou expirada.',
    });
    return;
  }

  request.userId = decoded.sub;
}
