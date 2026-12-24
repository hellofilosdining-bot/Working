import { FastifyRequest, FastifyReply } from 'fastify';
import { usersService } from './users.service.js';
import { addUserSchema, updateUserPasswordSchema, updateUserRoleSchema } from './users.schema.js';

export const usersController = {
  // Upserts the calling user's profile from their JWT claims
  async syncMe(req: FastifyRequest, reply: FastifyReply) {
    const user = await usersService.syncMe(
      req.user.sub,
      req.user.email,
      (req.user as { user_metadata?: { name?: string } }).user_metadata?.name ?? req.user.email,
    );
    reply.send({ data: user });
  },

  async list(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const users = await usersService.listForRestaurant(restaurantId);
    reply.send({ data: users });
  },

  async add(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = addUserSchema.parse(req.body);
    const { membership, tempPassword, isNewAccount } = await usersService.addToRestaurant(restaurantId, body);
    reply.status(201).send({ data: { membership, tempPassword, isNewAccount } });
  },

  async updateRole(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, userId } = req.params as { restaurantId: string; userId: string };
    const body = updateUserRoleSchema.parse(req.body);
    const membership = await usersService.updateRole(restaurantId, userId, body);
    reply.send({ data: membership });
  },

  async updatePassword(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, userId } = req.params as { restaurantId: string; userId: string };
    const { password } = updateUserPasswordSchema.parse(req.body);
    await usersService.updatePassword(restaurantId, userId, req.user.sub, password);
    reply.send({ data: { updated: true } });
  },

  async remove(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, userId } = req.params as { restaurantId: string; userId: string };
    await usersService.removeFromRestaurant(restaurantId, userId, req.user.sub);
    reply.status(204).send();
  },
};
