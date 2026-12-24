import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

const recipes = [
  { name: 'Latte - Classic - Cold', price: '225', ingredients: [
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Latte - Pistachio - Cold', price: '285', ingredients: [
    { name: 'Pistachio syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Latte - Fig and Honey - Cold', price: '375', ingredients: [
    { name: 'Fig syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Honey syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Latte - Salted Caramel - Cold', price: '280', ingredients: [
    { name: 'Caramel syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Salt', quantity: '1', unit: InventoryUnit.gm },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Latte - Brown Butter - Cold', price: '280', ingredients: [
    { name: 'Brown Butter syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Latte - Tiramisu - Cold', price: '345', ingredients: [
    { name: 'Tiramisu syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
    { name: 'Whipped cream', quantity: '20', unit: InventoryUnit.gm },
  ] },
  { name: 'Cappuccino - Classic - Cold', price: '210', ingredients: [
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Cappuccino - Cinnamon - Cold', price: '230', ingredients: [
    { name: 'Cinnamon syrup', quantity: '5', unit: InventoryUnit.ml },
    { name: 'Cinnamon', quantity: '2', unit: InventoryUnit.gm },
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
  ] },
  { name: 'Mocha - Cold', price: '245', ingredients: [
    { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
    { name: 'Milk', quantity: '120', unit: InventoryUnit.ml },
    { name: 'Chocolate syrup', quantity: '10', unit: InventoryUnit.ml },
    { name: 'Dark Chocolate', quantity: '15', unit: InventoryUnit.gm },
  ] },
];

async function main() {
  for (const recipe of recipes) {
    let menuItem = await prisma.menuItem.findFirst({
      where: { restaurantId: RESTAURANT_ID, name: recipe.name, isDeleted: false },
    });

    if (menuItem) {
      menuItem = await prisma.menuItem.update({
        where: { id: menuItem.id },
        data: { category: 'Coffee', isAvailable: true, price: new Prisma.Decimal(recipe.price), tag: 'veg' },
      });
    } else {
      menuItem = await prisma.menuItem.create({
        data: {
          restaurantId: RESTAURANT_ID,
          name: recipe.name,
          category: 'Coffee',
          price: new Prisma.Decimal(recipe.price),
          description: '',
          isAvailable: true,
          tag: 'veg',
        },
      });
    }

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

      await prisma.netInventory.upsert({
        where: { restaurantId_itemId: { restaurantId: RESTAURANT_ID, itemId: inventoryItem.id } },
        update: {},
        create: {
          restaurantId: RESTAURANT_ID,
          itemId: inventoryItem.id,
          quantityAvailable: new Prisma.Decimal(0),
        },
      });

      let quantity = ingredient.quantity;
      if (ingredient.unit === InventoryUnit.gm && inventoryItem.unit === InventoryUnit.kg) {
        quantity = new Prisma.Decimal(quantity).div(1000).toFixed(4);
      } else if (ingredient.unit === InventoryUnit.ml && inventoryItem.unit === InventoryUnit.litre) {
        quantity = new Prisma.Decimal(quantity).div(1000).toFixed(4);
      } else if (ingredient.unit === InventoryUnit.kg && inventoryItem.unit === InventoryUnit.gm) {
        quantity = new Prisma.Decimal(quantity).mul(1000).toFixed(4);
      } else if (ingredient.unit === InventoryUnit.litre && inventoryItem.unit === InventoryUnit.ml) {
        quantity = new Prisma.Decimal(quantity).mul(1000).toFixed(4);
      } else {
        quantity = new Prisma.Decimal(quantity).toFixed(4);
      }

      await prisma.recipe.create({
        data: {
          restaurantId: RESTAURANT_ID,
          menuItemId: menuItem.id,
          inventoryItemId: inventoryItem.id,
          quantityRequiredPerUnit: new Prisma.Decimal(quantity),
        },
      });
    }

    console.log(`Updated ${recipe.name}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
