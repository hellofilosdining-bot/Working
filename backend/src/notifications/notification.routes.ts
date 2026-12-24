import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { notificationController } from './notification.controller.js';

const RELAXED_READ  = { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } };

export async function notificationRoutes(fastify: FastifyInstance) {
  // All notification routes require auth only — they're user-scoped, not restaurant-scoped
  fastify.get(
    '/notifications',
    { ...RELAXED_READ, preHandler: [authenticate] },
    notificationController.list,
  );

  fastify.get(
    '/notifications/unread-count',
    { ...RELAXED_READ, preHandler: [authenticate] },
    notificationController.unreadCount,
  );

  fastify.patch(
    '/notifications/:id/read',
    { preHandler: [authenticate] },
    notificationController.markRead,
  );

  fastify.patch(
    '/notifications/read-all',
    { preHandler: [authenticate] },
    notificationController.markAllRead,
  );
}
