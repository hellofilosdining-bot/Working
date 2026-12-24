import { FastifyInstance } from 'fastify';
import { authenticate } from '../common/middleware/authenticate.js';
import { tenantGuard } from '../common/middleware/tenantGuard.js';
import { menuController } from './menu.controller.js';

export async function menuRoutes(fastify: FastifyInstance) {
  const anyMemberGuard = tenantGuard();
  const managerGuard = tenantGuard({ roles: ['owner', 'manager'] });
  const ownerGuard = tenantGuard({ roles: ['owner'] });

  fastify.get(
    '/restaurants/:restaurantId/menu/categories',
    { preHandler: [authenticate, anyMemberGuard] },
    menuController.listCategories,
  );

  fastify.post(
    '/restaurants/:restaurantId/menu/categories',
    { preHandler: [authenticate, ownerGuard] },
    menuController.createCategory,
  );

  fastify.delete(
    '/restaurants/:restaurantId/menu/categories/:categoryId',
    { preHandler: [authenticate, ownerGuard] },
    menuController.deleteCategory,
  );

  // All staff can view the menu
  fastify.get(
    '/restaurants/:restaurantId/menu',
    { preHandler: [authenticate, anyMemberGuard] },
    menuController.list,
  );

  fastify.get(
    '/restaurants/:restaurantId/menu/:menuItemId',
    { preHandler: [authenticate, anyMemberGuard] },
    menuController.getById,
  );

  // Only owner/manager can manage menu items
  fastify.post(
    '/restaurants/:restaurantId/menu',
    { preHandler: [authenticate, managerGuard] },
    menuController.create,
  );

  fastify.patch(
    '/restaurants/:restaurantId/menu/:menuItemId',
    { preHandler: [authenticate, managerGuard] },
    menuController.update,
  );

  fastify.delete(
    '/restaurants/:restaurantId/menu/:menuItemId',
    { preHandler: [authenticate, managerGuard] },
    menuController.delete,
  );
}
