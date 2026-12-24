import { FastifyRequest, FastifyReply } from 'fastify';
import { closingService } from './closing.service.js';
import { Errors } from '../common/errors/AppError.js';
import { reportCache } from '../reports/reports.cache.js';
import {
  createClosingSchema,
  varianceQuerySchema,
  sessionsQuerySchema,
  expectedRevenueQuerySchema,
} from './closing.schema.js';

export const closingController = {
  // POST /restaurants/:restaurantId/inventory/closing
  async createClosing(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createClosingSchema.parse(req.body);
    const role = req.membership?.role;
    if (!role) throw Errors.internal('Restaurant membership was not resolved');
    const inventoryOnly = role === 'kitchen';
    if (inventoryOnly && (
      body.actualCash !== undefined ||
      body.actualOnlinePayments !== undefined ||
      body.cashVarianceNote !== undefined
    )) {
      throw Errors.forbidden('Kitchen staff can submit inventory counts only');
    }
    if (!inventoryOnly && body.actualCash === undefined) {
      throw Errors.badRequest('Actual cash is required for cash reconciliation');
    }

    const result = await closingService.createClosing(
      restaurantId,
      req.user.sub,
      body,
      !inventoryOnly,
    );
    reportCache.invalidate(restaurantId);
    reply.status(201).send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/variance
  async getVariance(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = varianceQuerySchema.parse(req.query);
    const result = await closingService.getVariance(restaurantId, query);
    reply.send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/closing/sessions
  async getClosingSessions(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = sessionsQuerySchema.parse(req.query);
    const result = await closingService.getClosingSessions(restaurantId, query);
    reply.send({ data: result });
  },

  // GET /restaurants/:restaurantId/inventory/closing/expected-revenue?date=YYYY-MM-DD
  async getExpectedRevenue(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = expectedRevenueQuerySchema.parse(req.query);
    const result = await closingService.getExpectedRevenue(restaurantId, query);
    reply.send({ data: result });
  },
};
