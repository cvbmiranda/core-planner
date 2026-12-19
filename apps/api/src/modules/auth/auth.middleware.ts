import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Missing or invalid authorization token.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Missing or invalid authorization token.',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AccessTokenPayload;
    if (typeof decoded.sub !== 'string' || decoded.sub.length === 0) {
      await reply.code(401).send({
        error: 'Unauthorized',
        message: 'Invalid token subject.',
      });
      return;
    }

    request.userId = decoded.sub;
  } catch {
    await reply.code(401).send({
      error: 'Unauthorized',
      message: 'Invalid or expired token.',
    });
  }
}
