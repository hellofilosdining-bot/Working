import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { closingController } from './closing.controller.js';

export async function closingRoutes(fastify: FastifyInstance) {
  const managerGuard = tenantGuard({ roles: ['owner', 'manager'] });
  const inventoryGuard = tenantGuard({ roles: ['owner', 'manager', 'kitchen'] });

  // Expected revenue for a date — owner/manager only
  fastify.get(
    '/restaurants/:restaurantId/inventory/closing/expected-revenue',
    { preHandler: [authenticate, managerGuard] },
    closingController.getExpectedRevenue,
  );

  // Closing sessions list — owner/manager only
  fastify.get(
    '/restaurants/:restaurantId/inventory/closing/sessions',
    { preHandler: [authenticate, managerGuard] },
    closingController.getClosingSessions,
  );

  // Kitchen can submit inventory counts without accessing cash reconciliation.
  fastify.post(
    '/restaurants/:restaurantId/inventory/closing',
    { preHandler: [authenticate, inventoryGuard] },
    closingController.createClosing,
  );

  // Per-item inventory variance history.
  fastify.get(
    '/restaurants/:restaurantId/inventory/variance',
    { preHandler: [authenticate, inventoryGuard] },
    closingController.getVariance,
  );
}
