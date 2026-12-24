import { FastifyRequest, FastifyReply } from 'fastify';
import { auditService } from './audit.service.js';
import { listAuditLogsQuerySchema, listLedgerQuerySchema } from './audit.schema.js';

export const auditController = {
  async listAuditLogs(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listAuditLogsQuerySchema.parse(req.query);
    const result = await auditService.listAuditLogs(restaurantId, query);
    reply.send({ data: result });
  },

  async listLedger(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const query = listLedgerQuerySchema.parse(req.query);
    const result = await auditService.listLedger(restaurantId, query);
    reply.send({ data: result });
  },
};
