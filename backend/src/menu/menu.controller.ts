import { FastifyRequest, FastifyReply } from 'fastify';
import { menuService } from './menu.service.js';
import {
  createMenuCategorySchema,
  createMenuItemSchema,
  menuCategoryParamsSchema,
  updateMenuItemSchema,
} from './menu.schema.js';

export const menuController = {
  async listCategories(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const categories = await menuService.listCategories(restaurantId);
    reply.send({ data: categories });
  },

  async createCategory(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createMenuCategorySchema.parse(req.body);
    const category = await menuService.createCategory(restaurantId, body);
    reply.status(201).send({ data: category });
  },

  async deleteCategory(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const { categoryId } = menuCategoryParamsSchema.parse(req.params);
    await menuService.deleteCategory(restaurantId, categoryId);
    reply.status(204).send();
  },

  async list(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const onlyAvailable = (req.query as { available?: string }).available === 'true';
    const items = await menuService.list(restaurantId, onlyAvailable);
    reply.send({ data: items });
  },

  async getById(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, menuItemId } = req.params as {
      restaurantId: string;
      menuItemId: string;
    };
    const item = await menuService.getById(restaurantId, menuItemId);
    reply.send({ data: item });
  },

  async create(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = createMenuItemSchema.parse(req.body);
    const item = await menuService.create(restaurantId, body);
    reply.status(201).send({ data: item });
  },

  async update(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, menuItemId } = req.params as {
      restaurantId: string;
      menuItemId: string;
    };
    const body = updateMenuItemSchema.parse(req.body);
    const item = await menuService.update(restaurantId, menuItemId, body);
    reply.send({ data: item });
  },

  async delete(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, menuItemId } = req.params as {
      restaurantId: string;
      menuItemId: string;
    };
    await menuService.delete(restaurantId, menuItemId);
    reply.status(204).send();
  },
};
