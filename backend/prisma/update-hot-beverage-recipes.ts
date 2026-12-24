import 'dotenv/config';
import { InventoryUnit, Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

type Ingredient = { name: string; quantity: string; sourceUnit: 'kg' | 'gm' | 'litre' | 'ml' | 'pcs' };
type Recipe = { menuItemName: string; ingredients: Ingredient[] };

const recipes: Recipe[] = [
  { menuItemName: 'Espresso - Single', ingredients: [{ name: 'Coffee beans', quantity: '8', sourceUnit: 'gm' }] },
  { menuItemName: 'Espresso - Double', ingredients: [{ name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }] },
  { menuItemName: 'Americano', ingredients: [{ name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }] },
  { menuItemName: 'Latte - Classic', ingredients: [{ name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Latte - Pistachio', ingredients: [{ name: 'Pistachio syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Latte - Fig and Honey', ingredients: [{ name: 'Fig syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Honey syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Latte - Salted Caramel', ingredients: [{ name: 'Caramel syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Salt', quantity: '1', sourceUnit: 'gm' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Latte - Brown Butter', ingredients: [{ name: 'Brown Butter syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Latte - Tiramisu', ingredients: [{ name: 'Tiramisu syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Whipped cream', quantity: '20', sourceUnit: 'gm' }] },
  { menuItemName: 'Cappuccino - Classic', ingredients: [{ name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Cappuccino - Cinnamon', ingredients: [{ name: 'Cinnamon syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Cinnamon', quantity: '2', sourceUnit: 'gm' }, { name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Mocha', ingredients: [{ name: 'Coffee beans', quantity: '16', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Chocolate syrup', quantity: '10', sourceUnit: 'ml' }, { name: 'Dark Chocolate', quantity: '15', sourceUnit: 'gm' }] },
  { menuItemName: 'Masala Tea', ingredients: [{ name: 'Milk', quantity: '200', sourceUnit: 'ml' }, { name: 'Masala tea', quantity: '10', sourceUnit: 'gm' }, { name: 'Condensed milk', quantity: '5', sourceUnit: 'ml' }, { name: 'Sugar', quantity: '5', sourceUnit: 'gm' }] },
  { menuItemName: 'First Flush', ingredients: [{ name: 'First Flush tea', quantity: '2', sourceUnit: 'gm' }] },
  { menuItemName: 'Earl Grey', ingredients: [{ name: 'Earl Grey', quantity: '2', sourceUnit: 'gm' }] },
  { menuItemName: 'Honey Thyme', ingredients: [{ name: 'Honey', quantity: '2', sourceUnit: 'gm' }, { name: 'Thyme', quantity: '0.5', sourceUnit: 'gm' }, { name: 'Earl Grey', quantity: '2', sourceUnit: 'gm' }] },
  { menuItemName: "Emperor's Tea", ingredients: [{ name: 'Honey', quantity: '2', sourceUnit: 'gm' }, { name: 'Lemon', quantity: '0.25', sourceUnit: 'pcs' }, { name: 'Basil', quantity: '1', sourceUnit: 'gm' }, { name: 'Earl Grey', quantity: '2', sourceUnit: 'gm' }] },
  { menuItemName: 'Lemon Ginger', ingredients: [{ name: 'Lemon Ginger syrup', quantity: '2', sourceUnit: 'ml' }, { name: 'Earl Grey', quantity: '2', sourceUnit: 'gm' }] },
  { menuItemName: 'Matcha Hot - Classic', ingredients: [{ name: 'Matcha tea powder', quantity: '6', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }] },
  { menuItemName: 'Matcha Hot - Pistachio', ingredients: [{ name: 'Matcha tea powder', quantity: '6', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Pistachio syrup', quantity: '2', sourceUnit: 'ml' }] },
  { menuItemName: 'Matcha Hot - Salted Caramel', ingredients: [{ name: 'Matcha tea powder', quantity: '6', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Salt', quantity: '1', sourceUnit: 'gm' }, { name: 'Caramel syrup', quantity: '5', sourceUnit: 'ml' }] },
  { menuItemName: 'Matcha Hot - Brown Butter', ingredients: [{ name: 'Matcha tea powder', quantity: '6', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Brown Butter syrup', quantity: '5', sourceUnit: 'ml' }] },
  { menuItemName: 'Matcha Hot - Almond', ingredients: [{ name: 'Matcha tea powder', quantity: '6', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Almond syrup', quantity: '5', sourceUnit: 'ml' }] },
  { menuItemName: 'Noir Velvet', ingredients: [{ name: 'Chocolate powder', quantity: '30', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Dark Chocolate', quantity: '20', sourceUnit: 'gm' }, { name: 'Whipped cream', quantity: '30', sourceUnit: 'gm' }] },
  { menuItemName: 'Dolce Drama', ingredients: [{ name: 'Chocolate powder', quantity: '30', sourceUnit: 'gm' }, { name: 'Milk', quantity: '120', sourceUnit: 'ml' }, { name: 'Dark Chocolate', quantity: '20', sourceUnit: 'gm' }, { name: 'Tiramisu syrup', quantity: '5', sourceUnit: 'ml' }, { name: 'Whipped cream', quantity: '30', sourceUnit: 'gm' }] },
];

function convertQuantity(quantity: string, sourceUnit: Ingredient['sourceUnit'], inventoryUnit: InventoryUnit): string {
  const value = new Prisma.Decimal(quantity);
  if (inventoryUnit === InventoryUnit.kg && sourceUnit === 'gm') return value.div(1000).toFixed(4);
  if (inventoryUnit === InventoryUnit.litre && sourceUnit === 'ml') return value.div(1000).toFixed(4);
  if (inventoryUnit === InventoryUnit.gm && sourceUnit === 'kg') return value.mul(1000).toFixed(4);
  if (inventoryUnit === InventoryUnit.ml && sourceUnit === 'litre') return value.mul(1000).toFixed(4);
  if (sourceUnit === 'pcs' && inventoryUnit === InventoryUnit.kg) return value.toFixed(4);
  if (sourceUnit === 'pcs' && inventoryUnit === InventoryUnit.pcs) return value.toFixed(4);
  return value.toFixed(4);
}

function fallbackUnit(sourceUnit: Ingredient['sourceUnit']): InventoryUnit {
  if (sourceUnit === 'kg') return InventoryUnit.kg;
  if (sourceUnit === 'gm') return InventoryUnit.gm;
  if (sourceUnit === 'litre') return InventoryUnit.litre;
  if (sourceUnit === 'ml') return InventoryUnit.ml;
  return InventoryUnit.pcs;
}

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
        where: { restaurantId: RESTAURANT_ID, name: ingredient.name, isActive: true },
      });

      if (!inventoryItem) {
        inventoryItem = await prisma.inventoryItem.create({
          data: {
            restaurantId: RESTAURANT_ID,
            name: ingredient.name,
            unit: fallbackUnit(ingredient.sourceUnit),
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

      const quantity = convertQuantity(ingredient.quantity, ingredient.sourceUnit, inventoryItem.unit);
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
