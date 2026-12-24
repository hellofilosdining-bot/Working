import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { ordersController } from './orders.controller.js';

// Per-route rate limit configs
const STRICT_WRITE = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
const RELAXED_READ = { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } };

export async function orderRoutes(fastify: FastifyInstance) {
  const anyMemberGuard  = tenantGuard();
  const waiterAndAbove  = tenantGuard({ roles: ['owner', 'manager', 'waiter'] });
  const kitchenAndAbove = tenantGuard({ roles: ['owner', 'manager', 'kitchen'] });
  const orderStatusGuard = tenantGuard({ roles: ['owner', 'manager', 'waiter', 'kitchen'] });
  const managerGuard    = tenantGuard({ roles: ['owner', 'manager'] });

  // View orders — relaxed
  fastify.get(
    '/restaurants/:restaurantId/orders',
    { ...RELAXED_READ, preHandler: [authenticate, anyMemberGuard] },
    ordersController.list,
  );

  fastify.get(
    '/restaurants/:restaurantId/orders/:orderId',
    { ...RELAXED_READ, preHandler: [authenticate, anyMemberGuard] },
    ordersController.getById,
  );

  // Create order — strict (financial mutation)
  fastify.post(
    '/restaurants/:restaurantId/orders',
    { ...STRICT_WRITE, preHandler: [authenticate, waiterAndAbove] },
    ordersController.create,
  );

  // Staff may advance orders through kitchen preparation; ready is the final step.
  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/status',
    { preHandler: [authenticate, orderStatusGuard] },
    ordersController.updateStatus,
  );

  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/cancel',
    { ...STRICT_WRITE, preHandler: [authenticate, kitchenAndAbove] },
    ordersController.cancel,
  );

  // Payment update — strict (financial mutation)
  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/payment',
    { ...STRICT_WRITE, preHandler: [authenticate, managerGuard] },
    ordersController.updatePaymentStatus,
  );

  fastify.post(
    '/restaurants/:restaurantId/orders/:orderId/bill',
    { ...STRICT_WRITE, preHandler: [authenticate, managerGuard] },
    ordersController.generateBill,
  );

  // Add items to existing order — strict (inventory mutation)
  fastify.post(
    '/restaurants/:restaurantId/orders/:orderId/items',
    { ...STRICT_WRITE, preHandler: [authenticate, waiterAndAbove] },
    ordersController.addItems,
  );

  // Remove item from order — strict (inventory mutation)
  fastify.delete(
    '/restaurants/:restaurantId/orders/:orderId/items/:itemId',
    { ...STRICT_WRITE, preHandler: [authenticate, waiterAndAbove] },
    ordersController.removeItem,
  );

  // Update item quantity — strict (inventory mutation)
  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/items/:itemId',
    { ...STRICT_WRITE, preHandler: [authenticate, waiterAndAbove] },
    ordersController.updateItemQty,
  );

  // Kitchen staff may advance batches through Ready; ready batches are complete.
  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/batches/:batchId/status',
    { preHandler: [authenticate, orderStatusGuard] },
    ordersController.updateBatchStatus,
  );

  fastify.patch(
    '/restaurants/:restaurantId/orders/:orderId/batches/:batchId/cancel',
    { ...STRICT_WRITE, preHandler: [authenticate, kitchenAndAbove] },
    ordersController.cancelBatch,
  );
}
