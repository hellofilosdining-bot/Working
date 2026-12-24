import { FastifyRequest, FastifyReply } from 'fastify';
import { dashboardSummaryQuerySchema } from './dashboard.schema.js';
import { dashboardService } from './dashboard.service.js';

export const dashboardController = {
  async getSummary(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const { from, to } = dashboardSummaryQuerySchema.parse(req.query);
    const summary = await dashboardService.getSummary(restaurantId, from, to);
    return reply.send({ data: summary });
  },
};
