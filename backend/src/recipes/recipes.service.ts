import { Decimal } from '@prisma/client/runtime/library';
import { Prisma } from '@prisma/client';
import { InventoryUnit } from '@prisma/client';
import { prisma } from '../common/utils/prisma.js';
import { Errors } from '../common/errors/AppError.js';
import {
  DeleteRecipeLineInput,
  UpsertRecipeBulkInput,
  UpsertRecipeInput,
} from './recipes.schema.js';

export const recipesService = {
  // â”€â”€ Upsert one ingredient line â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Creates the recipe line if it doesn't exist; updates quantity if it does.

  async upsertLine(restaurantId: string, input: UpsertRecipeInput) {
    await assertMenuItemBelongsToRestaurant(restaurantId, input.menuItemId);
    await assertInventoryItemBelongsToRestaurant(restaurantId, input.inventoryItemId);

    return prisma.recipe.upsert({
      where: {
        restaurantId_menuItemId_inventoryItemId: {
          restaurantId,
          menuItemId: input.menuItemId,
          inventoryItemId: input.inventoryItemId,
        },
      },
      update: {
        quantityRequiredPerUnit: input.quantityRequiredPerUnit.toString(),
      },
      create: {
        restaurantId,
        menuItemId: input.menuItemId,
        inventoryItemId: input.inventoryItemId,
        quantityRequiredPerUnit: input.quantityRequiredPerUnit.toString(),
      },
      include: {
        inventoryItem: { select: { name: true, unit: true } },
        menuItem: { select: { name: true } },
      },
    });
  },

  // â”€â”€ Bulk replace â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Replaces the entire ingredient list for a menu item in a single transaction.
  // Existing lines not in the new list are deleted.

  async upsertBulk(restaurantId: string, input: UpsertRecipeBulkInput) {
    await assertMenuItemBelongsToRestaurant(restaurantId, input.menuItemId);

    // Validate all inventory items belong to this restaurant in one query
    const inventoryItems = await prisma.inventoryItem.findMany({
      where: {
        id: { in: input.ingredients.map((i) => i.inventoryItemId) },
        restaurantId,
        isActive: true,
      },
      select: { id: true },
    });
    const foundIds = new Set(inventoryItems.map((i) => i.id));
    const missing = input.ingredients
      .map((i) => i.inventoryItemId)
      .filter((id) => !foundIds.has(id));
    if (missing.length > 0) {
      throw Errors.badRequest(
        `Inventory items not found or inactive in this restaurant: ${missing.join(', ')}`,
      );
    }

    await prisma.$transaction(async (tx) => {
      // Delete all existing lines for this menu item
      await tx.recipe.deleteMany({
        where: { restaurantId, menuItemId: input.menuItemId },
      });

      await tx.recipe.createMany({
        data: input.ingredients.map((ingredient) => ({
          restaurantId,
          menuItemId: input.menuItemId,
          inventoryItemId: ingredient.inventoryItemId,
          quantityRequiredPerUnit: ingredient.quantityRequiredPerUnit.toString(),
        })),
      });
    }, { timeout: 30_000 });

    return prisma.recipe.findMany({
      where: { restaurantId, menuItemId: input.menuItemId },
      include: {
        inventoryItem: { select: { name: true, unit: true } },
      },
    });
  },

  // â”€â”€ Get recipe for a menu item â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  async getForMenuItem(restaurantId: string, menuItemId: string) {
    await assertMenuItemBelongsToRestaurant(restaurantId, menuItemId);

    return prisma.recipe.findMany({
      where: { restaurantId, menuItemId },
      include: {
        inventoryItem: { select: { id: true, name: true, unit: true, isActive: true } },
        menuItem: { select: { id: true, name: true } },
      },
      orderBy: { inventoryItem: { name: 'asc' } },
    });
  },

  // â”€â”€ List all recipes for a restaurant (grouped) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  async listAll(restaurantId: string) {
    const rows = await prisma.recipe.findMany({
      where: { restaurantId },
      include: {
        menuItem: { select: { id: true, name: true } },
        inventoryItem: { select: { id: true, name: true, unit: true } },
      },
      orderBy: [{ menuItem: { name: 'asc' } }, { inventoryItem: { name: 'asc' } }],
    });

    // Group by menu item for a cleaner API response
    const grouped = new Map<string, { menuItem: { id: string; name: string }; ingredients: typeof rows }>();
    for (const row of rows) {
      const key = row.menuItemId;
      if (!grouped.has(key)) {
        grouped.set(key, { menuItem: row.menuItem, ingredients: [] });
      }
      grouped.get(key)!.ingredients.push(row);
    }

    return Array.from(grouped.values());
  },

  // â”€â”€ Delete one ingredient line â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

  async deleteLine(restaurantId: string, input: DeleteRecipeLineInput) {
    const line = await prisma.recipe.findUnique({
      where: {
        restaurantId_menuItemId_inventoryItemId: {
          restaurantId,
          menuItemId: input.menuItemId,
          inventoryItemId: input.inventoryItemId,
        },
      },
    });
    if (!line) throw Errors.notFound('Recipe line not found');

    const remaining = await prisma.recipe.count({
      where: { restaurantId, menuItemId: input.menuItemId },
    });
    if (remaining <= 1) {
      throw Errors.badRequest(
        'Cannot delete the last ingredient in a recipe. Use bulk replace to replace the entire recipe instead.',
      );
    }

    await prisma.recipe.delete({ where: { id: line.id } });
  },

  // â”€â”€ Internal: resolve required deductions for an order â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Called by orders.service inside a transaction.
  // Returns a flat list of { inventoryItemId, requiredQty } per order line.
  // Items without a recipe are returned in a separate list so the caller can
  // decide whether to hard-fail or warn.

  async resolveOrderDeductions(
    tx: Prisma.TransactionClient,
    restaurantId: string,
    orderLines: { menuItemId: string; quantity: number }[],
  ): Promise<{
    deductions: { inventoryItemId: string; requiredQty: Decimal; menuItemNames: string[]; inventoryItemName: string; unit: InventoryUnit }[];
    missingRecipes: { menuItemId: string }[];
  }> {
    const menuItemIds = [...new Set(orderLines.map((l) => l.menuItemId))];

    const recipes = await tx.recipe.findMany({
      where: { restaurantId, menuItemId: { in: menuItemIds } },
      include: {
        menuItem: { select: { name: true } },
        inventoryItem: { select: { name: true, unit: true } },
      },
    });

    // Group recipes by menuItemId
    const recipesByMenuItem = new Map<string, typeof recipes>();
    for (const r of recipes) {
      if (!recipesByMenuItem.has(r.menuItemId)) recipesByMenuItem.set(r.menuItemId, []);
      recipesByMenuItem.get(r.menuItemId)!.push(r);
    }

    const missingRecipes: { menuItemId: string }[] = [];
    // Aggregate required quantity per inventory item across all order lines.
    // menuItemNames collects every menu item that contributed to this ingredient
    // deduction so the audit log accurately reflects all contributors.
    const aggregated = new Map<string, {
      inventoryItemId: string;
      requiredQty: Decimal;
      menuItemNames: string[];
      inventoryItemName: string;
      unit: InventoryUnit;
    }>();

    for (const line of orderLines) {
      const lineRecipes = recipesByMenuItem.get(line.menuItemId);
      if (!lineRecipes || lineRecipes.length === 0) {
        missingRecipes.push({ menuItemId: line.menuItemId });
        continue;
      }

      for (const recipe of lineRecipes) {
        const required = recipe.quantityRequiredPerUnit.mul(line.quantity);
        const key = recipe.inventoryItemId;
        if (aggregated.has(key)) {
          const existing = aggregated.get(key)!;
          existing.requiredQty = existing.requiredQty.add(required);
          if (!existing.menuItemNames.includes(recipe.menuItem.name)) {
            existing.menuItemNames.push(recipe.menuItem.name);
          }
        } else {
          aggregated.set(key, {
            inventoryItemId: recipe.inventoryItemId,
            requiredQty: new Decimal(required.toString()),
            menuItemNames: [recipe.menuItem.name],
            inventoryItemName: recipe.inventoryItem.name,
            unit: recipe.inventoryItem.unit as InventoryUnit,
          });
        }
      }
    }

    return {
      deductions: Array.from(aggregated.values()),
      missingRecipes,
    };
  },
};

// â”€â”€ Guards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

async function assertMenuItemBelongsToRestaurant(restaurantId: string, menuItemId: string) {
  const item = await prisma.menuItem.findFirst({
    where: { id: menuItemId, restaurantId },
    select: { id: true },
  });
  if (!item) throw Errors.notFound('Menu item not found in this restaurant');
}

async function assertInventoryItemBelongsToRestaurant(
  restaurantId: string,
  inventoryItemId: string,
) {
  const item = await prisma.inventoryItem.findFirst({
    where: { id: inventoryItemId, restaurantId, isActive: true },
    select: { id: true },
  });
  if (!item) throw Errors.notFound('Inventory item not found or inactive in this restaurant');
}
