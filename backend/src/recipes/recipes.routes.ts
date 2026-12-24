import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { recipesController } from './recipes.controller.js';

export async function recipeRoutes(fastify: FastifyInstance) {
  const anyMember    = tenantGuard();
  const managerGuard = tenantGuard({ roles: ['owner', 'manager'] });

  // All staff can view recipes (kitchen needs to know ingredient lists)
  fastify.get(
    '/restaurants/:restaurantId/recipes',
    { preHandler: [authenticate, anyMember] },
    recipesController.listAll,
  );

  fastify.get(
    '/restaurants/:restaurantId/recipes/:menuItemId',
    { preHandler: [authenticate, anyMember] },
    recipesController.getForMenuItem,
  );

  // Only owner/manager can manage recipe definitions
  fastify.post(
    '/restaurants/:restaurantId/recipes',
    { preHandler: [authenticate, managerGuard] },
    recipesController.upsertLine,
  );

  fastify.post(
    '/restaurants/:restaurantId/recipes/bulk',
    { preHandler: [authenticate, managerGuard] },
    recipesController.upsertBulk,
  );

  fastify.delete(
    '/restaurants/:restaurantId/recipes/line',
    { preHandler: [authenticate, managerGuard] },
    recipesController.deleteLine,
  );
}
