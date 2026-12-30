import type { FastifyInstance } from 'fastify';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  applyStarterTemplateForUser,
  isStarterTemplateId,
  STARTER_TEMPLATES,
} from './templates.service.js';

export async function templatesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/templates', { preHandler: [authenticate] }, async (_request, reply) => {
    return reply.code(200).send({ templates: STARTER_TEMPLATES });
  });

  app.post(
    '/templates/:templateId/apply',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { templateId } = request.params as { templateId: string };
      if (!isStarterTemplateId(templateId)) {
        return reply.code(404).send({
          error: 'NotFound',
          message: 'Modelo pronto não encontrado.',
        });
      }

      const result = await applyStarterTemplateForUser(request.userId, templateId);
      return reply.code(200).send(result);
    }
  );
}
