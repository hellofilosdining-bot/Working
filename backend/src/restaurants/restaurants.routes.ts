import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { restaurantsController } from './restaurants.controller.js';

export async function restaurantRoutes(fastify: FastifyInstance) {
  // List all restaurants the calling user belongs to
  fastify.get('/restaurants', { preHandler: [authenticate] }, restaurantsController.listMine);

  // Create a new restaurant — caller automatically becomes owner
  fastify.post('/restaurants', { preHandler: [authenticate] }, restaurantsController.create);

  // Get a single restaurant (only members can read)
  fastify.get(
    '/restaurants/:restaurantId',
    { preHandler: [authenticate, tenantGuard()] },
    restaurantsController.getById,
  );

  // Only the restaurant owner may change its receipt/business details.
  fastify.patch(
    '/restaurants/:restaurantId',
    { preHandler: [authenticate, tenantGuard({ roles: ['owner'] })] },
    restaurantsController.update,
  );
}
