import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { auditController } from './audit.controller.js';

export async function auditRoutes(app: FastifyInstance) {
  const managerGuard = tenantGuard({ roles: ['owner', 'manager'] });
  const READ_LIMIT   = { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } };

  app.get(
    '/restaurants/:restaurantId/audit-logs',
    { preHandler: [authenticate, managerGuard], ...READ_LIMIT },
    auditController.listAuditLogs,
  );

  app.get(
    '/restaurants/:restaurantId/audit-logs/ledger',
    { preHandler: [authenticate, managerGuard], ...READ_LIMIT },
    auditController.listLedger,
  );
}
