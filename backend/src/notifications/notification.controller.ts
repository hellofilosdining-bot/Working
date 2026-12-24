import { FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { notificationService } from './notification.service.js';

const listQuerySchema = z.object({
  restaurantId: z.string().min(1).max(128).optional(),
  unreadOnly:   z.enum(['true', 'false']).optional(),
  limit:        z.coerce.number().int().positive().max(100).default(30),
  offset:       z.coerce.number().int().min(0).default(0),
});

export const notificationController = {

  // GET /notifications
  async list(req: FastifyRequest, reply: FastifyReply) {
    const query = listQuerySchema.parse(req.query);
    const result = await notificationService.listNotifications(req.user.sub, {
      restaurantId: query.restaurantId,
      unreadOnly:   query.unreadOnly === 'true',
      limit:        query.limit,
      offset:       query.offset,
    });
    reply.send({ data: result });
  },

  // GET /notifications/unread-count
  async unreadCount(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.query as { restaurantId?: string };
    const count = await notificationService.getUnreadCount(req.user.sub, restaurantId);
    reply.send({ data: { count } });
  },

  // PATCH /notifications/:id/read
  async markRead(req: FastifyRequest, reply: FastifyReply) {
    const { id } = req.params as { id: string };
    const notification = await notificationService.markRead(req.user.sub, id);
    reply.send({ data: notification });
  },

  // PATCH /notifications/read-all
  async markAllRead(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.body as { restaurantId?: string };
    const result = await notificationService.markAllRead(req.user.sub, restaurantId);
    reply.send({ data: result });
  },
};
