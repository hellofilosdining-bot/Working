import { FastifyRequest, FastifyReply } from 'fastify';
import { recipesService } from './recipes.service.js';
import {
  deleteRecipeLineSchema,
  upsertRecipeBulkSchema,
  upsertRecipeSchema,
} from './recipes.schema.js';

export const recipesController = {
  // POST /restaurants/:restaurantId/recipes
  async upsertLine(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = upsertRecipeSchema.parse(req.body);
    const line = await recipesService.upsertLine(restaurantId, body);
    reply.status(201).send({ data: line });
  },

  // POST /restaurants/:restaurantId/recipes/bulk
  async upsertBulk(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = upsertRecipeBulkSchema.parse(req.body);
    const lines = await recipesService.upsertBulk(restaurantId, body);
    reply.status(201).send({ data: lines });
  },

  // GET /restaurants/:restaurantId/recipes
  async listAll(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const recipes = await recipesService.listAll(restaurantId);
    reply.send({ data: recipes });
  },

  // GET /restaurants/:restaurantId/recipes/:menuItemId
  async getForMenuItem(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId, menuItemId } = req.params as {
      restaurantId: string;
      menuItemId: string;
    };
    const recipe = await recipesService.getForMenuItem(restaurantId, menuItemId);
    reply.send({ data: recipe });
  },

  // DELETE /restaurants/:restaurantId/recipes/line
  async deleteLine(req: FastifyRequest, reply: FastifyReply) {
    const { restaurantId } = req.params as { restaurantId: string };
    const body = deleteRecipeLineSchema.parse(req.body);
    await recipesService.deleteLine(restaurantId, body);
    reply.status(204).send();
  },
};
