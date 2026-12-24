import { FastifyRequest, FastifyReply } from 'fastify';
import { ordersService } from './orders.service.js';
import { emitToRestaurant } from '../socket.js';
import { reportCache } from '../reports/reports.cache.js';
import { notificationService } from '../notifications/notification.service.js';
import { Errors } from '../common/errors/AppError.js';
import {
  addOrderItemsSchema,
  createOrderSchema,
  generateBillSchema,
  updateBatchStatusSchema,
  updateOrderItemSchema,
  updateOrderStatusSchema,
  updatePaymentStatusSchema,
  listOrdersQuerySchema,
} from './orders.schema.js';

const KITCHEN_ALLOWED_STATUSES = new Set(['confirmed', 'preparing', 'ready']);

async function notifyWaiter(
  req: FastifyRequest,
  restaurantId: string,
  userId: string,
  notification: Parameters<typeof notificationService.createForWaiter>[2],
) {
  try {
    await notificationService.createForWaiter(restaurantId, userId, notification);
  } catch (error) {
    req.log.error({ err: error, restaurantId, userId }, 'Failed to create waiter order notification');
  }
}

async function notifyKitchen(
  req: FastifyRequest,
  restaurantId: string,
  notification: Parameters<typeof notificationService.createForRestaurantKitchen>[1],
) {
  try {
    await notificationService.createForRestaurantKitchen(restaurantId, notification);
  } catch (error) {
    req.log.error({ err: error, restaurantId }, 'Failed to create kitchen order notification');
  }
}

export const ordersController = {
  async list(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listOrdersQuerySchema.parse(req.query);
    const result = await ordersService.list(restaurantId, query);
    reply.send({ data: result });
  },

  async getById(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const order = await ordersService.getById(restaurantId, orderId);
    reply.send({ data: order });
  },

  async create(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createOrderSchema.parse(req.body);
    const { created, ...result } = await ordersService.create(
      restaurantId, req.user.sub, body, req.id as string,
    );
    if (created) {
      emitToRestaurant(restaurantId, 'kitchen-order-received');
      const table = body.orderType === 'TAKEAWAY'
        ? (body.customerName ? `Takeaway – ${body.customerName}` : 'Takeaway')
        : (body.tableNumber ? `Table ${body.tableNumber}` : 'A table');
      const itemCount = body.items.reduce((sum, item) => sum + item.quantity, 0);
      await notifyKitchen(req, restaurantId, {
        type: 'new_order',
        title: `New order for ${table}`,
        message: `${itemCount} item${itemCount === 1 ? '' : 's'} waiting in the kitchen.`,
      });
    }
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: result });
  },

  async updateStatus(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const { status } = updateOrderStatusSchema.parse(req.body);
    if (req.membership?.role === 'kitchen' && !KITCHEN_ALLOWED_STATUSES.has(status)) {
      throw Errors.forbidden('Kitchen staff can only advance orders through preparation.');
    }
    const order = await ordersService.updateStatus(restaurantId, orderId, status, req.user.sub);
    if (status === 'confirmed' || status === 'preparing' || status === 'ready') {
      const table = order.tableNumber ? `Table ${order.tableNumber}` : 'The order';
      await notifyWaiter(req, restaurantId, order.createdBy, {
        type: status === 'ready' ? 'dish_ready' : 'order_confirmed',
        title: status === 'ready' ? 'Order ready' : 'Order confirmed',
        message: status === 'ready'
          ? `${table} order is ready for delivery.`
          : status === 'preparing'
            ? `${table} order is confirmed and cooking has started.`
            : `${table} order is confirmed.`,
      });
    }
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async cancel(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const order = await ordersService.updateStatus(restaurantId, orderId, 'cancelled', req.user.sub);
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async updatePaymentStatus(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const { paymentStatus } = updatePaymentStatusSchema.parse(req.body);
    const order = await ordersService.updatePaymentStatus(restaurantId, orderId, paymentStatus, req.user.sub);
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async generateBill(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const { discountPercent } = generateBillSchema.parse(req.body ?? {});
    const order = await ordersService.generateBill(
      restaurantId,
      orderId,
      discountPercent,
      req.user.sub,
    );
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async addItems(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId } = req.params as { restaurantId: string; orderId: string };
    const body = addOrderItemsSchema.parse(req.body);
    const order = await ordersService.addItems(restaurantId, orderId, req.user.sub, body);
    emitToRestaurant(restaurantId, 'kitchen-order-received');
    const table = order.tableNumber ? `Table ${order.tableNumber}` : 'A table';
    const itemCount = body.items.reduce((sum, item) => sum + item.quantity, 0);
    await notifyKitchen(req, restaurantId, {
      type: 'new_order',
      title: `New items for ${table}`,
      message: `${itemCount} item${itemCount === 1 ? '' : 's'} waiting in the kitchen.`,
    });
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async removeItem(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId, itemId } = req.params as {
      restaurantId: string; orderId: string; itemId: string;
    };
    const order = await ordersService.removeItem(restaurantId, orderId, itemId, req.user.sub);
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async updateItemQty(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId, itemId } = req.params as {
      restaurantId: string; orderId: string; itemId: string;
    };
    const { quantity } = updateOrderItemSchema.parse(req.body);
    const order = await ordersService.updateItemQty(
      restaurantId, orderId, itemId, quantity, req.user.sub,
    );
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },

  async updateBatchStatus(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId, batchId } = req.params as {
      restaurantId: string; orderId: string; batchId: string;
    };
    const { status } = updateBatchStatusSchema.parse(req.body);
    if (req.membership?.role === 'kitchen' && !KITCHEN_ALLOWED_STATUSES.has(status)) {
      throw Errors.forbidden('Kitchen staff can only advance batches through preparation.');
    }
    const batch = await ordersService.updateBatchStatus(restaurantId, orderId, batchId, status);
    if (status === 'confirmed' || status === 'preparing' || status === 'ready') {
      const table = batch.order.tableNumber ? `Table ${batch.order.tableNumber}` : 'The order';
      const dishes = batch.items.map((item: { name: string; quantity: number }) =>
        `${item.quantity} × ${item.name}`,
      ).join(', ');
      await notifyWaiter(req, restaurantId, batch.order.createdBy, {
        type: status === 'ready' ? 'dish_ready' : 'order_confirmed',
        title: status === 'ready' ? 'Dish ready' : 'Order confirmed',
        message: status === 'ready'
          ? `${table}: ${dishes || 'Order'} is ready.`
          : status === 'preparing'
            ? `${table} order is confirmed and cooking has started.`
            : `${table} order is confirmed.`,
      });
    }
    emitToRestaurant(restaurantId, 'orders-updated');
    reply.send({ data: batch });
  },

  async cancelBatch(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, orderId, batchId } = req.params as {
      restaurantId: string; orderId: string; batchId: string;
    };
    const order = await ordersService.cancelBatch(restaurantId, orderId, batchId, req.user.sub);
    emitToRestaurant(restaurantId, 'orders-updated');
    reportCache.invalidate(restaurantId);
    reply.send({ data: order });
  },
};
