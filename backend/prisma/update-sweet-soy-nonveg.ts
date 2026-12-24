import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

const ingredients = [
  { name: 'Soy sauce', quantity: '5', unit: InventoryUnit.ml },
  { name: 'Sugar', quantity: '2', unit: InventoryUnit.gm },
  { name: 'Yellow Bell', quantity: '15', unit: InventoryUnit.gm },
  { name: 'Red Bell', quantity: '15', unit: InventoryUnit.gm },
  { name: 'Capcicum', quantity: '15', unit: InventoryUnit.gm },
  { name: 'Cornflour', quantity: '5', unit: InventoryUnit.gm },
  { name: 'Basil', quantity: '5', unit: InventoryUnit.kg },
  { name: 'Celery', quantity: '15', unit: InventoryUnit.kg },
  { name: 'Chicken', quantity: '160', unit: InventoryUnit.kg },
  { name: 'Coriander', quantity: '5', unit: InventoryUnit.gm },
  { name: 'Cream', quantity: '60', unit: InventoryUnit.ml },
  { name: 'Garlic', quantity: '0.015', unit: InventoryUnit.kg },
  { name: 'Leek', quantity: '15', unit: InventoryUnit.kg },
  { name: 'Onion', quantity: '0.01', unit: InventoryUnit.kg },
  { name: 'Parsley', quantity: '10', unit: InventoryUnit.kg },
  { name: 'Rice', quantity: '100', unit: InventoryUnit.gm },
];

function convertQuantity(quantity: string, sourceUnit: InventoryUnit, targetUnit: InventoryUnit) {
  const value = new Prisma.Decimal(quantity);
  if (sourceUnit === InventoryUnit.gm && targetUnit === InventoryUnit.kg) {
    return value.div(1000).toFixed(4);
  }
  if (sourceUnit === InventoryUnit.ml && targetUnit === InventoryUnit.litre) {
    return value.div(1000).toFixed(4);
  }
  if (sourceUnit === InventoryUnit.kg && targetUnit === InventoryUnit.gm) {
    return value.mul(1000).toFixed(4);
  }
  if (sourceUnit === InventoryUnit.litre && targetUnit === InventoryUnit.ml) {
    return value.mul(1000).toFixed(4);
  }
  return value.toFixed(4);
}

async function main() {
  const menuItem = await prisma.menuItem.findFirst({
    where: { restaurantId: RESTAURANT_ID, name: 'Sweet Soy - Non Veg', isDeleted: false },
  });
  if (!menuItem) throw new Error('Sweet Soy - Non Veg menu item not found');

  await prisma.recipe.deleteMany({
    where: { restaurantId: RESTAURANT_ID, menuItemId: menuItem.id },
  });

  for (const ingredient of ingredients) {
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

    await prisma.netInventory.upsert({
      where: { restaurantId_itemId: { restaurantId: RESTAURANT_ID, itemId: inventoryItem.id } },
      update: {},
      create: {
        restaurantId: RESTAURANT_ID,
        itemId: inventoryItem.id,
        quantityAvailable: new Prisma.Decimal(0),
      },
    });

    const quantity = convertQuantity(ingredient.quantity, ingredient.unit, inventoryItem.unit);
    await prisma.recipe.create({
      data: {
        restaurantId: RESTAURANT_ID,
        menuItemId: menuItem.id,
        inventoryItemId: inventoryItem.id,
        quantityRequiredPerUnit: new Prisma.Decimal(quantity),
      },
    });
  }

  console.log(`Updated Sweet Soy - Non Veg with ${ingredients.length} ingredients`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
