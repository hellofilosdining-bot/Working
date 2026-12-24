import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';
const ingredients = [
  { name: 'Whipped cream', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Cooking cream', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Condensed milk', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Vanilla essence', quantity: '1', unit: InventoryUnit.ml },
  { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
];

async function main() {
  const menuItem = await prisma.menuItem.findFirst({
    where: { restaurantId: RESTAURANT_ID, name: 'Affogatto', isDeleted: false },
  });

  if (!menuItem) throw new Error('Affogatto menu item not found');

  await prisma.recipe.deleteMany({
    where: { restaurantId: RESTAURANT_ID, menuItemId: menuItem.id },
  });

  for (const ingredient of ingredients) {
    const inventoryItem = await prisma.inventoryItem.upsert({
      where: {
        restaurantId_name: {
          restaurantId: RESTAURANT_ID,
          name: ingredient.name,
        },
      },
      update: { unit: ingredient.unit, isActive: true },
      create: {
        restaurantId: RESTAURANT_ID,
        name: ingredient.name,
        unit: ingredient.unit,
      },
    });

    await prisma.netInventory.upsert({
      where: {
        restaurantId_itemId: {
          restaurantId: RESTAURANT_ID,
          itemId: inventoryItem.id,
        },
      },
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
        quantityRequiredPerUnit: new Prisma.Decimal(ingredient.quantity),
      },
    });
  }

  const saved = await prisma.recipe.findMany({
    where: { restaurantId: RESTAURANT_ID, menuItemId: menuItem.id },
    include: { inventoryItem: { select: { name: true, unit: true } } },
    orderBy: { inventoryItem: { name: 'asc' } },
  });

  console.log(`Updated Affogatto with ${saved.length} ingredients`);
  for (const line of saved) {
    console.log(`${line.inventoryItem.name}: ${line.quantityRequiredPerUnit} ${line.inventoryItem.unit}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
