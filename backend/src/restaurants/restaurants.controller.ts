import { FastifyRequest, FastifyReply } from 'fastify';
import { restaurantsService } from './restaurants.service.js';
import { createRestaurantSchema, updateRestaurantSchema } from './restaurants.schema.js';

export const restaurantsController = {
  async create(req: FastifyRequest, reply: FastifyReply) {
    const body = createRestaurantSchema.parse(req.body);
    const { sub, email, user_metadata } = req.user;
    const name: string =
      (user_metadata as Record<string, unknown> | undefined)?.['full_name'] as string
      || (user_metadata as Record<string, unknown> | undefined)?.['name'] as string
      || email
      || sub;
    const restaurant = await restaurantsService.create(body, sub, email ?? '', name);
    reply.status(201).send({ data: restaurant });
  },

  async getById(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const restaurant = await restaurantsService.getById(restaurantId);
    reply.send({ data: restaurant });
  },

  async update(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = updateRestaurantSchema.parse(req.body);
    const restaurant = await restaurantsService.update(restaurantId, body);
    reply.send({ data: restaurant });
  },

  async listMine(req: FastifyRequest, reply: FastifyReply) {
    const restaurants = await restaurantsService.listForUser(req.user.sub);
    reply.send({ data: restaurants });
  },
};
