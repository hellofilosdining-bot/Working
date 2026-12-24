import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { usersController } from './users.controller.js';

export async function userRoutes(fastify: FastifyInstance) {
  // Sync calling user's profile (no restaurant scope needed)
  fastify.get('/users/me', { preHandler: [authenticate] }, usersController.syncMe);

  const ownerOnlyGuard = tenantGuard({ roles: ['owner'] });

  fastify.get(
    '/restaurants/:restaurantId/users',
    { preHandler: [authenticate, tenantGuard()] },
    usersController.list,
  );

  fastify.post(
    '/restaurants/:restaurantId/users',
    { preHandler: [authenticate, ownerOnlyGuard] },
    usersController.add,
  );

  fastify.patch(
    '/restaurants/:restaurantId/users/:userId/role',
    { preHandler: [authenticate, ownerOnlyGuard] },
    usersController.updateRole,
  );

  fastify.patch(
    '/restaurants/:restaurantId/users/:userId/password',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, preHandler: [authenticate, ownerOnlyGuard] },
    usersController.updatePassword,
  );

  fastify.delete(
    '/restaurants/:restaurantId/users/:userId',
    { preHandler: [authenticate, ownerOnlyGuard] },
    usersController.remove,
  );
}
