import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

const recipes = [
  {
    menuItemName: 'The Whole Cluck',
    ingredients: [
      { name: 'Chicken', quantity: '1', unit: InventoryUnit.kg },
      { name: 'Potato', quantity: '60', unit: InventoryUnit.gm },
      { name: 'Cream', quantity: '30', unit: InventoryUnit.ml },
      { name: 'Cheese Block', quantity: '15', unit: InventoryUnit.gm },
      { name: 'Parsley', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Milk', quantity: '20', unit: InventoryUnit.ml },
      { name: 'Carrot', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Brocollie', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Red Bell', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Yellow Bell', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Zucinni', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Yellow Zucinni', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Peas', quantity: '5', unit: InventoryUnit.gm },
      { name: 'Mushroom', quantity: '50', unit: InventoryUnit.gm },
    ],
  },
  {
    menuItemName: 'Lord of the Platter',
    ingredients: [
      { name: 'Paneer', quantity: '0.255', unit: InventoryUnit.kg },
      { name: 'Potato', quantity: '0.210', unit: InventoryUnit.kg },
      { name: 'Cooking Oil', quantity: '0.110', unit: InventoryUnit.litre },
      { name: 'Soyabean', quantity: '0.100', unit: InventoryUnit.kg },
      { name: 'Cooking Cream', quantity: '0.075', unit: InventoryUnit.litre },
      { name: 'Cheese Blend', quantity: '0.025', unit: InventoryUnit.kg },
      { name: 'Cornflour', quantity: '0.020', unit: InventoryUnit.kg },
      { name: 'Onion', quantity: '0.020', unit: InventoryUnit.kg },
      { name: 'Capsicum', quantity: '0.019', unit: InventoryUnit.kg },
      { name: 'Red Bell', quantity: '0.019', unit: InventoryUnit.kg },
      { name: 'Yellow Bell', quantity: '0.019', unit: InventoryUnit.kg },
      { name: 'Garlic', quantity: '0.015', unit: InventoryUnit.kg },
      { name: 'Gram Flour', quantity: '0.015', unit: InventoryUnit.kg },
      { name: 'Beans', quantity: '0.014', unit: InventoryUnit.kg },
      { name: 'Green Peas', quantity: '0.014', unit: InventoryUnit.kg },
      { name: 'Broccoli', quantity: '0.011', unit: InventoryUnit.kg },
      { name: 'Cheese Block', quantity: '0.010', unit: InventoryUnit.kg },
      { name: 'Lettuce', quantity: '0.010', unit: InventoryUnit.kg },
      { name: 'Panko', quantity: '0.010', unit: InventoryUnit.kg },
      { name: 'Carrot', quantity: '0.009', unit: InventoryUnit.kg },
      { name: 'Parsley', quantity: '0.006', unit: InventoryUnit.kg },
      { name: 'Celery', quantity: '0.005', unit: InventoryUnit.kg },
      { name: 'Cherry Tomatoes', quantity: '0.005', unit: InventoryUnit.kg },
      { name: 'Leek', quantity: '0.005', unit: InventoryUnit.kg },
      { name: 'Almond', quantity: '0.004', unit: InventoryUnit.kg },
      { name: 'Black Raisin', quantity: '0.004', unit: InventoryUnit.kg },
      { name: 'Cashew', quantity: '0.004', unit: InventoryUnit.kg },
      { name: 'Pista', quantity: '0.004', unit: InventoryUnit.kg },
      { name: 'Raisin', quantity: '0.004', unit: InventoryUnit.kg },
      { name: 'Basil', quantity: '0.002', unit: InventoryUnit.kg },
      { name: 'Black Pepper', quantity: '0.002', unit: InventoryUnit.kg },
      { name: 'Salt', quantity: '0.002', unit: InventoryUnit.kg },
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

    console.log(`Updated ${recipe.menuItemName} with ${recipe.ingredients.length} ingredients`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
