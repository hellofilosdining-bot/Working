import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { inventoryController } from './inventory.controller.js';

const STRICT_WRITE = { config: { rateLimit: { max: 30,  timeWindow: '1 minute' } } };
const RELAXED_READ = { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } };

export async function inventoryRoutes(fastify: FastifyInstance) {
  const anyMember    = tenantGuard();
  const inventoryGuard = tenantGuard({ roles: ['owner', 'manager', 'kitchen'] });

  // ── Items (master catalogue) ──────────────────────────────────────────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/items',
    { ...RELAXED_READ, preHandler: [authenticate, anyMember] },
    inventoryController.listItems,
  );

  fastify.post(
    '/restaurants/:restaurantId/inventory/items',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.createItem,
  );

  fastify.patch(
    '/restaurants/:restaurantId/inventory/items/:itemId',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.updateItem,
  );

  fastify.patch(
    '/restaurants/:restaurantId/inventory/items/:itemId/deactivate',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.deactivateItem,
  );

  // ── Raw inventory purchase ────────────────────────────────────────────────
  fastify.post(
    '/restaurants/:restaurantId/inventory/purchase',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.purchase,
  );

  // ── Raw batch listing (used by process modal for batch selection) ─────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/batches',
    { ...RELAXED_READ, preHandler: [authenticate, inventoryGuard] },
    inventoryController.listRawBatches,
  );

  // ── Processing (raw batch → usable inventory) ─────────────────────────────
  fastify.post(
    '/restaurants/:restaurantId/inventory/process',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.process,
  );

  // ── Usable (net) inventory ────────────────────────────────────────────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/net',
    { ...RELAXED_READ, preHandler: [authenticate, anyMember] },
    inventoryController.listNet,
  );

  // ── Adjustments ───────────────────────────────────────────────────────────
  fastify.post(
    '/restaurants/:restaurantId/inventory/adjust',
    { ...STRICT_WRITE, preHandler: [authenticate, inventoryGuard] },
    inventoryController.adjust,
  );

  // ── Logs ──────────────────────────────────────────────────────────────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/logs',
    { ...RELAXED_READ, preHandler: [authenticate, inventoryGuard] },
    inventoryController.listLogs,
  );

  // ── Wastage analytics ─────────────────────────────────────────────────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/analytics/wastage',
    { ...RELAXED_READ, preHandler: [authenticate, inventoryGuard] },
    inventoryController.wastageAnalytics,
  );

  // ── Invariant check (audit / debug tool) ─────────────────────────────────
  fastify.get(
    '/restaurants/:restaurantId/inventory/validate/:itemId',
    { ...RELAXED_READ, preHandler: [authenticate, inventoryGuard] },
    inventoryController.validateInventory,
  );
}
