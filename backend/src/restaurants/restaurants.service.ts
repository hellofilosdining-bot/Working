import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import { DEFAULT_MENU_CATEGORIES } from '../menu/menu.constants.js';
import { CreateRestaurantInput, UpdateRestaurantInput } from './restaurants.schema.js';

export const restaurantsService = {
  async create(
    input: CreateRestaurantInput,
    ownerUserId: string,
    ownerEmail: string,
    ownerName: string,
  ) {
    const restaurant = await prisma.$transaction(async (tx) => {
      const r = await tx.restaurant.create({ data: input });

      await tx.menuCategory.createMany({
        data: DEFAULT_MENU_CATEGORIES.map((name, sortOrder) => ({
          restaurantId: r.id,
          name,
          sortOrder,
        })),
      });

      // Upsert the owner's user row with real data from the JWT payload.
      // update: {} keeps existing data if the row already exists.
      await tx.user.upsert({
        where: { id: ownerUserId },
        update: { email: ownerEmail, name: ownerName },
        create: { id: ownerUserId, email: ownerEmail, name: ownerName },
      });

      await tx.restaurantUser.create({
        data: { restaurantId: r.id, userId: ownerUserId, role: 'owner' },
      });

      return r;
    });

    return restaurant;
  },

  async getById(restaurantId: string) {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });
    if (!restaurant) throw Errors.notFound('Restaurant not found');
    return restaurant;
  },

  async update(restaurantId: string, input: UpdateRestaurantInput) {
    await restaurantsService.getById(restaurantId);
    return prisma.restaurant.update({
      where: { id: restaurantId },
      data: input,
    });
  },

  async listForUser(userId: string) {
    const memberships = await prisma.restaurantUser.findMany({
      where: { userId, isActive: true },
      include: { restaurant: true },
    });
    return memberships.map((m) => ({ ...m.restaurant, role: m.role }));
  },
};
