/* Diagnostic: explain why menu items show Out of stock (availableServings === 0). */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const restaurant = await prisma.restaurant.findFirst({
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true },
  });
  if (!restaurant) {
    console.log('No restaurant found');
    return;
  }
  console.log(`Restaurant: ${restaurant.name} (${restaurant.id})\n`);

  const items = await prisma.menuItem.findMany({
    where: { restaurantId: restaurant.id, isDeleted: false },
    select: { id: true, name: true, isAvailable: true },
    orderBy: { name: 'asc' },
  });

  const recipes = await prisma.recipe.findMany({
    where: { restaurantId: restaurant.id },
    select: {
      menuItemId: true,
      quantityRequiredPerUnit: true,
      inventoryItem: {
        select: {
          name: true,
          isActive: true,
          netInventory: {
            where: { restaurantId: restaurant.id },
            select: { quantityAvailable: true },
          },
        },
      },
    },
  });

  const byMenuItem = new Map<string, typeof recipes>();
  for (const r of recipes) {
    const list = byMenuItem.get(r.menuItemId) ?? [];
    list.push(r);
    byMenuItem.set(r.menuItemId, list);
  }

  const zeroRows: string[] = [];
  const okRows: string[] = [];

  for (const item of items) {
    const itemRecipes = byMenuItem.get(item.id);
    if (!itemRecipes || itemRecipes.length === 0) {
      okRows.push(`${item.name}: no recipe -> unlimited`);
      continue;
    }
    let minServings = Number.POSITIVE_INFINITY;
    let binding = '';
    for (const r of itemRecipes) {
      const ing = r.inventoryItem;
      const netQty = ing.netInventory[0]?.quantityAvailable;
      let servings: number;
      let reason: string;
      if (!ing.isActive) {
        servings = 0;
        reason = `ingredient "${ing.name}" is INACTIVE`;
      } else if (netQty === undefined) {
        servings = 0;
        reason = `ingredient "${ing.name}" has NO net_inventory row (never processed)`;
      } else {
        servings = netQty.div(r.quantityRequiredPerUnit).floor().toNumber();
        reason =
          `ingredient "${ing.name}" net=${netQty.toFixed(4)} ` +
          `needs=${r.quantityRequiredPerUnit.toFixed(4)}/serving -> ${servings} servings`;
      }
      if (servings < minServings) {
        minServings = servings;
        binding = reason;
      }
    }
    const line = `${item.name}: servings=${minServings}${item.isAvailable ? '' : ' (also isAvailable=false)'} | binding: ${binding}`;
    (minServings === 0 ? zeroRows : okRows).push(line);
  }

  console.log(`=== OUT OF STOCK (${zeroRows.length}) ===`);
  for (const line of zeroRows) console.log('  ' + line);
  console.log(`\n=== IN STOCK (${okRows.length}) ===`);
  for (const line of okRows) console.log('  ' + line);

  // Inventory-level status: which ingredients themselves are empty/missing.
  const invItems = await prisma.inventoryItem.findMany({
    where: { restaurantId: restaurant.id },
    select: {
      name: true,
      isActive: true,
      unit: true,
      netInventory: {
        where: { restaurantId: restaurant.id },
        select: { quantityAvailable: true },
      },
    },
    orderBy: { name: 'asc' },
  });
  const flagged = invItems.filter((i) => !i.isActive || !i.netInventory[0] || i.netInventory[0].quantityAvailable.lessThanOrEqualTo(0));
  console.log(`\n=== INGREDIENTS AT/BELOW ZERO, INACTIVE, OR MISSING NET STOCK (${flagged.length}) ===`);
  for (const i of flagged) {
    const qty = i.netInventory[0]?.quantityAvailable;
    console.log(
      `  ${i.name}${i.isActive ? '' : ' [INACTIVE]'}${qty === undefined ? ' [NO net_inventory ROW]' : ` net=${qty.toFixed(4)} ${i.unit ?? ''}`}`,
    );
  }
  const positive = invItems.filter((i) => i.isActive && i.netInventory[0]?.quantityAvailable.greaterThan(0)).length;
  console.log(`\nSummary: ${invItems.length} ingredients total, ${positive} with positive net stock.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
