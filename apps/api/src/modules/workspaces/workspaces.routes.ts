import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, requireCsrfHeader } from '../auth/auth.middleware.js';
import {
  acceptWorkspaceInviteForUser,
  ALLOWED_SHAREABLE_MODULES,
  createWorkspaceForUser,
  createWorkspaceInviteForOwner,
  deleteWorkspaceForOwner,
  getPlanOverviewForUser,
  getWorkspaceSharedOverview,
  removeWorkspaceMemberForUser,
  updateUserPlanTier,
  updateWorkspaceModulesForOwner,
  WorkspaceError,
} from './workspaces.repository.js';

const uuidSchema = z.string().uuid('ID inválido.');
const shareableModuleSchema = z.enum(
  ALLOWED_SHAREABLE_MODULES as ['shopping', 'meals', 'finances', 'habits', 'reading']
);

const updatePlanSchema = z.object({
  plan_tier: z.enum(['free', 'couple', 'family'], {
    errorMap: () => ({ message: 'Plano deve ser free, couple ou family.' }),
  }),
});

const createWorkspaceSchema = z.object({
  name: z
    .string({ required_error: 'Nome do espaço é obrigatório.' })
    .trim()
    .min(2, 'Nome do espaço deve ter pelo menos 2 caracteres.')
    .max(80, 'Nome do espaço deve ter no máximo 80 caracteres.'),
  plan_tier: z.enum(['couple', 'family'], {
    errorMap: () => ({ message: 'Tipo de espaço deve ser couple ou family.' }),
  }),
  shared_modules: z.array(shareableModuleSchema).max(5).optional(),
});

const updateModulesSchema = z.object({
  shared_modules: z.array(shareableModuleSchema).max(5),
});

const inviteMemberSchema = z.object({
  email: z
    .string({ required_error: 'E-mail é obrigatório.' })
    .trim()
    .email('Informe um e-mail válido.')
    .max(254),
});

export async function workspacesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me/plan', { preHandler: [authenticate] }, async (request, reply) => {
    try {
      const overview = await getPlanOverviewForUser(request.userId);
      return reply.code(200).send(overview);
    } catch (error: unknown) {
      if (error instanceof WorkspaceError) {
        return reply
          .code(error.statusCode)
          .send({ error: error.name, message: error.message });
      }
      throw error;
    }
  });

  app.put(
    '/me/plan',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = updatePlanSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Plano inválido.',
        });
      }
      try {
        const plan_tier = await updateUserPlanTier(request.userId, parsed.data.plan_tier);
        return reply.code(200).send({ plan_tier });
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.post(
    '/workspaces',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const parsed = createWorkspaceSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Dados do espaço inválidos.',
        });
      }
      try {
        const workspace = await createWorkspaceForUser(request.userId, parsed.data);
        return reply.code(201).send({ workspace });
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.patch(
    '/workspaces/:id/modules',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const parsed = updateModulesSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'Módulos inválidos.',
        });
      }
      try {
        const shared_modules = await updateWorkspaceModulesForOwner(
          idParsed.data,
          request.userId,
          parsed.data.shared_modules
        );
        return reply.code(200).send({ shared_modules });
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.post(
    '/workspaces/:id/invites',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const idParsed = uuidSchema.safeParse(id);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      const parsed = inviteMemberSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          message: parsed.error.issues[0]?.message ?? 'E-mail inválido.',
        });
      }
      try {
        const invite = await createWorkspaceInviteForOwner(
          idParsed.data,
          request.userId,
          parsed.data.email
        );
        return reply.code(201).send({ invite });
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.post(
    '/workspaces/invites/:inviteId/accept',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { inviteId } = request.params as { inviteId: string };
      const idParsed = uuidSchema.safeParse(inviteId);
      if (!idParsed.success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      try {
        const result = await acceptWorkspaceInviteForUser(idParsed.data, request.userId);
        return reply.code(200).send(result);
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.delete(
    '/workspaces/:id/members/:memberUserId',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id, memberUserId } = request.params as {
        id: string;
        memberUserId: string;
      };
      if (
        !uuidSchema.safeParse(id).success ||
        !uuidSchema.safeParse(memberUserId).success
      ) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      try {
        await removeWorkspaceMemberForUser(id, request.userId, memberUserId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.delete(
    '/workspaces/:id',
    { preHandler: [requireCsrfHeader, authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!uuidSchema.safeParse(id).success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      try {
        await deleteWorkspaceForOwner(id, request.userId);
        return reply.code(204).send();
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );

  app.get(
    '/workspaces/:id/shared-overview',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!uuidSchema.safeParse(id).success) {
        return reply
          .code(400)
          .send({ error: 'ValidationError', message: 'ID inválido.' });
      }
      try {
        const overview = await getWorkspaceSharedOverview(id, request.userId);
        return reply.code(200).send({ overview });
      } catch (error: unknown) {
        if (error instanceof WorkspaceError) {
          return reply
            .code(error.statusCode)
            .send({ error: error.name, message: error.message });
        }
        throw error;
      }
    }
  );
}
