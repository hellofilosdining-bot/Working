import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { staffController } from './staff.controller.js';

const STRICT_WRITE = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
const RELAXED_READ = { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } };

export async function staffRoutes(fastify: FastifyInstance) {
  const ownerGuard   = tenantGuard({ roles: ['owner'] });
  const managerGuard = tenantGuard({ roles: ['owner', 'manager'] });

  // ── Staff CRUD ────────────────────────────────────────────────────────────

  fastify.post(
    '/restaurants/:restaurantId/staff',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.createStaff,
  );

  fastify.get(
    '/restaurants/:restaurantId/staff',
    { ...RELAXED_READ, preHandler: [authenticate, managerGuard] },
    staffController.listStaff,
  );

  fastify.get(
    '/restaurants/:restaurantId/staff/:staffId',
    { ...RELAXED_READ, preHandler: [authenticate, managerGuard] },
    staffController.getStaff,
  );

  fastify.patch(
    '/restaurants/:restaurantId/staff/:staffId',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.updateStaff,
  );

  fastify.patch(
    '/restaurants/:restaurantId/staff/:staffId/deactivate',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.deactivateStaff,
  );

  // ── Salary ────────────────────────────────────────────────────────────────

  fastify.post(
    '/restaurants/:restaurantId/salary/generate',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.generateSalary,
  );

  fastify.get(
    '/restaurants/:restaurantId/salary',
    { ...RELAXED_READ, preHandler: [authenticate, managerGuard] },
    staffController.listSalary,
  );

  fastify.get(
    '/restaurants/:restaurantId/salary/:recordId',
    { ...RELAXED_READ, preHandler: [authenticate, managerGuard] },
    staffController.getSalary,
  );

  fastify.post(
    '/restaurants/:restaurantId/salary/:recordId/adjustments',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.addAdjustment,
  );

  fastify.delete(
    '/restaurants/:restaurantId/salary/:recordId/adjustments/:index',
    { ...STRICT_WRITE, preHandler: [authenticate, ownerGuard] },
    staffController.removeAdjustment,
  );

  fastify.patch(
    '/restaurants/:restaurantId/salary/:recordId/pay',
    { ...STRICT_WRITE, preHandler: [authenticate, managerGuard] },
    staffController.markPaid,
  );
}
