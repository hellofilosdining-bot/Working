import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import { Prisma } from '@prisma/client';
import {
  CreateMenuCategoryInput,
  CreateMenuItemInput,
  UpdateMenuItemInput,
} from './menu.schema.js';

export const menuService = {
  async listCategories(restaurantId: string) {
    return prisma.menuCategory.findMany({
      where: { restaurantId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  },

  async createCategory(restaurantId: string, input: CreateMenuCategoryInput) {
    try {
      const currentOrder = await prisma.menuCategory.aggregate({
        where: { restaurantId },
        _max: { sortOrder: true },
      });
      return await prisma.menuCategory.create({
        data: {
          restaurantId,
          name: input.name,
          sortOrder: (currentOrder._max.sortOrder ?? -1) + 1,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw Errors.conflict(`Category "${input.name}" already exists`);
      }
      throw error;
    }
  },

  async deleteCategory(restaurantId: string, categoryId: string) {
    return prisma.$transaction(async (tx) => {
      const category = await tx.menuCategory.findFirst({
        where: { id: categoryId, restaurantId },
        select: { id: true, name: true },
      });
      if (!category) throw Errors.notFound('Menu category not found');

      await tx.menuItem.updateMany({
        where: { restaurantId, category: category.name },
        data: { category: null },
      });

      await tx.menuCategory.delete({ where: { id: category.id } });
    });
  },

  async create(restaurantId: string, input: CreateMenuItemInput) {
    if (input.category?.trim()) {
      const category = await prisma.menuCategory.findUnique({
        where: { restaurantId_name: { restaurantId, name: input.category.trim() } },
        select: { id: true },
      });
      if (!category) throw Errors.badRequest('Select a category belonging to this restaurant');
    }

    return prisma.menuItem.create({
      data: { ...input, category: input.category?.trim() || null, restaurantId },
    });
  },

  async list(restaurantId: string, onlyAvailable = false) {
    const items = await prisma.menuItem.findMany({
      where: {
        restaurantId,
        isDeleted: false,
        ...(onlyAvailable ? { isAvailable: true } : {}),
      },
      orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
    const recipes = await prisma.recipe.findMany({
      where: { restaurantId, menuItemId: { in: items.map((item) => item.id) } },
      select: {
        menuItemId: true,
        quantityRequiredPerUnit: true,
        inventoryItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            isActive: true,
            netInventory: {
              where: { restaurantId },
              select: { quantityAvailable: true },
            },
          },
        },
      },
    });

    type LimitingIngredient = {
      inventoryItemId: string;
      name: string;
      unit: string;
      quantityAvailable: number | null;
      requiredPerServing: number;
      reason: 'insufficient_stock' | 'missing_net_inventory' | 'inactive_ingredient';
    };

    const availableServingsByMenuItem = new Map<string, number>();
    const limitingByMenuItem = new Map<string, LimitingIngredient>();

    for (const recipe of recipes) {
      const ing = recipe.inventoryItem;
      const netQty = ing.netInventory[0]?.quantityAvailable;

      let servings: number;
      let reason: LimitingIngredient['reason'];
      if (!ing.isActive) {
        servings = 0;
        reason = 'inactive_ingredient';
      } else if (netQty === undefined) {
        servings = 0;
        reason = 'missing_net_inventory';
      } else {
        servings = netQty.div(recipe.quantityRequiredPerUnit).floor().toNumber();
        reason = 'insufficient_stock';
      }

      const currentLimit = availableServingsByMenuItem.get(recipe.menuItemId);
      if (currentLimit === undefined || servings < currentLimit) {
        availableServingsByMenuItem.set(recipe.menuItemId, servings);
        limitingByMenuItem.set(recipe.menuItemId, {
          inventoryItemId: ing.id,
          name: ing.name,
          unit: ing.unit,
          quantityAvailable: netQty === undefined ? null : netQty.toNumber(),
          requiredPerServing: recipe.quantityRequiredPerUnit.toNumber(),
          reason,
        });
      }
    }

    return items.map((item) => ({
      ...item,
      availableServings: availableServingsByMenuItem.get(item.id) ?? null,
      // The ingredient that caps this item's serving count. Always populated
      // for items with recipes (not just when out of stock), so low limits
      // like "only 2 servings" can be explained too. The reason field is
      // 'insufficient_stock' when net stock exists but caps the count,
      // 'missing_net_inventory' when the usable-stock row does not exist,
      // and 'inactive_ingredient' when the ingredient is deactivated.
      stockLimitingIngredient: limitingByMenuItem.get(item.id) ?? null,
    }));
  },

  async getById(restaurantId: string, menuItemId: string) {
    const item = await prisma.menuItem.findFirst({
      where: { id: menuItemId, restaurantId, isDeleted: false },
    });
    if (!item) throw Errors.notFound('Menu item not found');
    return item;
  },

  async update(restaurantId: string, menuItemId: string, input: UpdateMenuItemInput) {
    await menuService.getById(restaurantId, menuItemId); // throws 404 if not found/wrong restaurant
    const categoryName = input.category?.trim();
    if (categoryName) {
      const category = await prisma.menuCategory.findUnique({
        where: { restaurantId_name: { restaurantId, name: categoryName } },
        select: { id: true },
      });
      if (!category) throw Errors.badRequest('Select a category belonging to this restaurant');
    }

    return prisma.menuItem.update({
      where: { id: menuItemId },
      data: {
        ...input,
        ...(input.category !== undefined ? { category: categoryName || null } : {}),
      },
    });
  },

  async delete(restaurantId: string, menuItemId: string) {
    await menuService.getById(restaurantId, menuItemId);
    return prisma.menuItem.update({
      where: { id: menuItemId },
      data: { isDeleted: true },
    });
  },
};
