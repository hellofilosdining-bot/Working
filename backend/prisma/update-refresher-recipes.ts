import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

const recipes = [
  {
    menuItemName: 'Agave Picante',
    ingredients: [
      { name: 'Agave syrup', quantity: '5', unit: InventoryUnit.ml },
      { name: 'Lemon', quantity: '0.5', unit: InventoryUnit.pcs },
      { name: 'Ginger ale', quantity: '0.5', unit: InventoryUnit.litre },
    ],
  },
  {
    menuItemName: 'Cranberry Fizz',
    ingredients: [
      { name: 'Cranberry Syrup', quantity: '5', unit: InventoryUnit.ml },
      { name: 'Ginger ale', quantity: '0.5', unit: InventoryUnit.litre },
    ],
  },
  {
    menuItemName: 'Pomegranate Fizz',
    ingredients: [
      { name: 'Pomegranate Syrup', quantity: '5', unit: InventoryUnit.ml },
      { name: 'Ginger ale', quantity: '0.5', unit: InventoryUnit.litre },
    ],
  },
];

async function main() {
  for (const recipe of recipes) {
    const menuItem = await prisma.menuItem.findFirst({
      where: { restaurantId: RESTAURANT_ID, name: recipe.menuItemName, isDeleted: false },
    });
    if (!menuItem) throw new Error(`${recipe.menuItemName} menu item not found`);

    await prisma.recipe.deleteMany({
      where: { restaurantId: RESTAURANT_ID, menuItemId: menuItem.id },
    });

    for (const ingredient of recipe.ingredients) {
      let inventoryItem = await prisma.inventoryItem.findFirst({
        where: { restaurantId: RESTAURANT_ID, name: ingredient.name },
      });

      if (inventoryItem) {
        inventoryItem = await prisma.inventoryItem.update({
          where: { id: inventoryItem.id },
          data: { isActive: true },
        });
      } else {
        inventoryItem = await prisma.inventoryItem.create({
          data: {
            restaurantId: RESTAURANT_ID,
            name: ingredient.name,
            unit: ingredient.unit,
          },
        });
      }

      let quantity = new Prisma.Decimal(ingredient.quantity).toFixed(4);
      if (ingredient.unit === InventoryUnit.ml && inventoryItem.unit === InventoryUnit.litre) {
        quantity = new Prisma.Decimal(ingredient.quantity).div(1000).toFixed(4);
      } else if (ingredient.unit === InventoryUnit.litre && inventoryItem.unit === InventoryUnit.ml) {
        quantity = new Prisma.Decimal(ingredient.quantity).mul(1000).toFixed(4);
      }

      await prisma.netInventory.upsert({
        where: { restaurantId_itemId: { restaurantId: RESTAURANT_ID, itemId: inventoryItem.id } },
        update: {},
        create: {
          restaurantId: RESTAURANT_ID,
          itemId: inventoryItem.id,
          quantityAvailable: new Prisma.Decimal(0),
        },
      });

      await prisma.recipe.create({
        data: {
          restaurantId: RESTAURANT_ID,
          menuItemId: menuItem.id,
          inventoryItemId: inventoryItem.id,
          quantityRequiredPerUnit: new Prisma.Decimal(quantity),
        },
      });
    }

    console.log(`Updated ${recipe.menuItemName} with ${recipe.ingredients.length} ingredients`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
