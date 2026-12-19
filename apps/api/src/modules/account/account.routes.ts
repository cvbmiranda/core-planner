import type { FastifyInstance } from 'fastify';
import { authenticate } from '../auth/auth.middleware.js';
import { deleteUserAccount, exportUserData } from './account.service.js';

export async function accountRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me/export', { preHandler: [authenticate] }, async (request, reply) => {
    const exported = await exportUserData(request.userId);
    if (!exported) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'User account not found.',
      });
    }

    return reply.code(200).send(exported);
  });

  app.delete('/me', { preHandler: [authenticate] }, async (request, reply) => {
    const deleted = await deleteUserAccount(request.userId);
    if (!deleted) {
      return reply.code(404).send({
        error: 'NotFound',
        message: 'User account not found.',
      });
    }

    return reply.code(204).send();
  });
}
