import { FastifyRequest, FastifyReply } from 'fastify';
import { tablesService } from './tables.service.js';
import { emitToRestaurant } from '../socket.js';
import { createTableSchema, updateTableSchema } from './tables.schema.js';

export const tablesController = {
  async list(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const tables = await tablesService.list(restaurantId);
    reply.send({ data: tables });
  },

  async create(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createTableSchema.parse(req.body);
    const table = await tablesService.create(restaurantId, body);
    emitToRestaurant(restaurantId, 'tables-updated');
    reply.status(201).send({ data: table });
  },

  async update(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, tableId } = req.params as { restaurantId: string; tableId: string };
    const body = updateTableSchema.parse(req.body);
    const table = await tablesService.update(restaurantId, tableId, body);
    emitToRestaurant(restaurantId, 'tables-updated');
    reply.send({ data: table });
  },

  async delete(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, tableId } = req.params as { restaurantId: string; tableId: string };
    await tablesService.delete(restaurantId, tableId);
    emitToRestaurant(restaurantId, 'tables-updated');
    reply.status(204).send();
  },
};
