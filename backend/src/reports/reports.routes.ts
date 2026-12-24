import { FastifyInstance } from 'fastify';
import { authenticate }    from '../common/middleware/authenticate.js';
import { tenantGuard }     from '../common/middleware/tenantGuard.js';
import { reportsController } from './reports.controller.js';

export async function reportRoutes(fastify: FastifyInstance) {
  const ownerManagerGuard = tenantGuard({ roles: ['owner', 'manager'] });

  // POST /restaurants/:restaurantId/reports/generate
  // Rate-limited to 10/min — report generation is expensive
  fastify.post(
    '/restaurants/:restaurantId/reports/generate',
    {
      preHandler: [authenticate, ownerManagerGuard],
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    reportsController.generate,
  );
}
