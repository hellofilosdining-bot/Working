import { FastifyRequest, FastifyReply } from 'fastify';
import { inventoryService } from './inventory.service.js';
import { emitToRestaurant } from '../socket.js';
import { reportCache } from '../reports/reports.cache.js';
import {
  adjustInventorySchema,
  createInventoryItemSchema,
  listLogsQuerySchema,
  listRawBatchesSchema,
  processInventorySchema,
  purchaseInventorySchema,
  updateInventoryItemSchema,
  wastageAnalyticsSchema,
} from './inventory.schema.js';

export const inventoryController = {
  // POST /restaurants/:restaurantId/inventory/items
  async createItem(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createInventoryItemSchema.parse(req.body);
    const item = await inventoryService.createItem(restaurantId, body);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: item });
  },

  // PATCH /restaurants/:restaurantId/inventory/items/:itemId
  async updateItem(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, itemId } = req.params as { restaurantId: string; itemId: string };
    const body = updateInventoryItemSchema.parse(req.body);
    const item = await inventoryService.updateItem(restaurantId, itemId, body);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: item });
  },

  // PATCH /restaurants/:restaurantId/inventory/items/:itemId/deactivate
  async deactivateItem(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, itemId } = req.params as { restaurantId: string; itemId: string };
    const item = await inventoryService.deactivateItem(restaurantId, itemId);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: item });
  },

  // GET /restaurants/:restaurantId/inventory/items
  async listItems(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const items = await inventoryService.listItems(restaurantId);
    reply.send({ data: items });
  },

  // POST /restaurants/:restaurantId/inventory/purchase
  async purchase(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = purchaseInventorySchema.parse(req.body);
    const result = await inventoryService.purchase(restaurantId, req.user.sub, body);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: result });
  },

  // POST /restaurants/:restaurantId/inventory/process
  async process(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = processInventorySchema.parse(req.body);
    const result = await inventoryService.process(restaurantId, req.user.sub, body);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/batches
  async listRawBatches(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listRawBatchesSchema.parse(req.query);
    const batches = await inventoryService.listRawBatches(restaurantId, query);
    reply.send({ data: batches });
  },

  // GET /restaurants/:restaurantId/inventory/net
  async listNet(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const net = await inventoryService.listNet(restaurantId);
    reply.send({ data: net });
  },

  // POST /restaurants/:restaurantId/inventory/adjust
  async adjust(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = adjustInventorySchema.parse(req.body);
    const result = await inventoryService.adjust(restaurantId, req.user.sub, body);
    emitToRestaurant(restaurantId, 'inventory-updated');
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/logs
  async listLogs(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listLogsQuerySchema.parse(req.query);
    const logs = await inventoryService.listLogs(restaurantId, query);
    reply.send({ data: logs });
  },

  // GET /restaurants/:restaurantId/inventory/validate/:itemId
  async validateInventory(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, itemId } = req.params as { restaurantId: string; itemId: string };
    const result = await inventoryService.validateInventory(restaurantId, itemId);
    reply.send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/analytics/wastage
  async wastageAnalytics(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = wastageAnalyticsSchema.parse(req.query);
    const result = await inventoryService.wastageAnalytics(restaurantId, query);
    reply.send({ data: result });
  },
};
