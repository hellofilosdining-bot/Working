import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { dashboardController } from './dashboard.controller.js';

export async function dashboardRoutes(fastify: FastifyInstance) {
  fastify.get(
    '/restaurants/:restaurantId/dashboard/summary',
    { preHandler: [authenticate, tenantGuard()] },
    dashboardController.getSummary,
  );
}
