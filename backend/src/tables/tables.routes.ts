import { FastifyPluginAsync } from 'fastify';
import { tablesController } from './tables.controller.js';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';

export const tablesRoutes: FastifyPluginAsync = async (app) => {
  const anyMember   = tenantGuard();
  const managerOnly = tenantGuard({ roles: ['owner', 'manager'] });

  // All routes here are prefixed with /api/v1/restaurants/:restaurantId/tables
  app.get('/',            { preHandler: [authenticate, anyMember] },   tablesController.list);
  app.post('/',           { preHandler: [authenticate, managerOnly] }, tablesController.create);
  app.patch('/:tableId',  { preHandler: [authenticate, managerOnly] }, tablesController.update);
  app.delete('/:tableId', { preHandler: [authenticate, managerOnly] }, tablesController.delete);
};
