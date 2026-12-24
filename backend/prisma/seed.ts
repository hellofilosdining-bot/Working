/**
 * Seed — Filos Dining and Coffee
 *
 * Run from project root:
 *   cd backend && npx dotenv -e ../.env -- npx tsx prisma/seed.ts
 *
 * Creates:
 *  - Restaurant: Filos Dining and Coffee
 *  - Owner: Ratri Ghosh  (hello.filosdining@gmail.com / Filos_2026)
 *  - 11 tables: I1–I8 (indoor, capacity 4) + O1–O3 (outdoor, capacity 2)
 *  - Full menu from FILOS_Categorized_Menu.xlsx (Food + Beverage)
 */
import 'dotenv/config';
import { PrismaClient, Prisma, FoodTag, InventoryUnit } from '@prisma/client';
import { createAuthUser, findAuthUserByEmail } from '../src/common/utils/supabaseAdmin.js';

const prisma = new PrismaClient();

const RESTAURANT_ID = 'filos000-0000-4000-f000-000000000001';

// ── Owner ────────────────────────────────────────────────────────────────────
const OWNER = {
  email:    'hello.filosdining@gmail.com',
  name:     'Ratri Ghosh',
  password: 'Filos_2026',
  role:     'owner' as const,
};

// ── Tables ───────────────────────────────────────────────────────────────────
const TABLES = [
  // Indoor
  { name: 'I1', capacity: 5, section: 'Indoor' },
  { name: 'I2', capacity: 2, section: 'Indoor' },
  { name: 'I3', capacity: 5, section: 'Indoor' },
  { name: 'I4', capacity: 5, section: 'Indoor' },
  { name: 'I5', capacity: 4, section: 'Indoor' },
  { name: 'I6', capacity: 2, section: 'Indoor' },
  { name: 'I7', capacity: 4, section: 'Indoor' },
  { name: 'I8', capacity: 4, section: 'Indoor' },
  // Outdoor
  { name: 'O1', capacity: 2, section: 'Outdoor' },
  { name: 'O2', capacity: 2, section: 'Outdoor' },
  { name: 'O3', capacity: 2, section: 'Outdoor' },
];

const FRESH_GARDEN_BROTH_INGREDIENTS = [
  { name: 'Carrot', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Broccoli', quantity: '0.01', unit: InventoryUnit.kg },
  { name: 'Onion', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Garlic', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Yellow Bell paper', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Red Bell paper', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Capcicum', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Salt', quantity: '0.001', unit: InventoryUnit.pcs },
  { name: 'Black Pepper', quantity: '0.001', unit: InventoryUnit.kg },
  { name: 'Lettuce', quantity: '0.005', unit: InventoryUnit.kg },
  { name: 'Ice-berg lettuce', quantity: '0.005', unit: InventoryUnit.kg },
];

const AFFOGATTO_INGREDIENTS = [
  { name: 'Whipped cream', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Cooking cream', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Condensed milk', quantity: '30', unit: InventoryUnit.ml },
  { name: 'Vanilla essence', quantity: '1', unit: InventoryUnit.ml },
  { name: 'Coffee beans', quantity: '16', unit: InventoryUnit.gm },
];

// ── Menu items ────────────────────────────────────────────────────────────────
// Format: { category, name, price, description, tag }
// Items with variants become separate entries named "ItemName - Variant"
// "Milk Options" (add-ons) are skipped as they are not standalone menu items.
const MENU_ITEMS: {
  category: string;
  name: string;
  price: number;
  description: string;
  tag: FoodTag;
}[] = [
  // ── Soups ──────────────────────────────────────────────────────────────────
  { category: 'Soups', name: 'Tomato Basil Soup',   price: 250, description: 'A clear broth with chunks of tomato finished with basil', tag: FoodTag.veg    },
  { category: 'Soups', name: 'Lemon Egg Broth',     price: 270, description: 'A clear broth egg drop soup with a hint of lemon',        tag: FoodTag.nonveg },
  { category: 'Soups', name: 'Protein Broth',       price: 340, description: 'Slow cooked meat and vegetables soup',                    tag: FoodTag.nonveg },
  { category: 'Soups', name: 'Fresh Garden Broth',  price: 350, description: 'Aromatic herbs and vegetables slow cooked soup',          tag: FoodTag.veg    },

  // ── Starters ──────────────────────────────────────────────────────────────
  { category: 'Starters', name: 'Polo Roulade',         price: 320,  description: 'Stuffed and rolled chicken breast served with relish and wedges',               tag: FoodTag.nonveg },
  { category: 'Starters', name: 'Legume Roulade',       price: 380,  description: 'Stuffed and rolled vegetables served with relish and wedges',                    tag: FoodTag.veg    },
  { category: 'Starters', name: 'Polo Cheddar Bomb',    price: 255,  description: 'Overnight marinated chicken stuffed with cheese served with salad and wedges',  tag: FoodTag.nonveg },
  { category: 'Starters', name: 'Cheddar Heaven Bomb',  price: 285,  description: 'Marinated vegetables stuffed with cheese served with salad and wedges',         tag: FoodTag.veg    },
  { category: 'Starters', name: 'Polo Beurre Pillow',   price: 360,  description: 'Spicy chicken marinated overnight. Baked and rolled. Served with relish',       tag: FoodTag.nonveg },
  { category: 'Starters', name: 'Beurre Pillow',        price: 380,  description: 'Spicy vegetable marinated overnight. Baked and rolled. Served with relish',     tag: FoodTag.veg    },
  { category: 'Starters', name: 'Classic Wedges',       price: 180,  description: 'Crispy, golden potato wedges seasoned with herbs and spices',                   tag: FoodTag.veg    },
  { category: 'Starters', name: 'Belgian Fries',        price: 280,  description: 'Classic potato wedges finished with cream cheese sauce',                        tag: FoodTag.veg    },
  { category: 'Starters', name: 'Keefta Polo',          price: 320,  description: 'Minced meat roundels slow cooked. Served with tzatziki and wedges',             tag: FoodTag.nonveg },
  { category: 'Starters', name: 'Keefta Legume',        price: 350,  description: 'Minced legume roundels slow cooked. Served with tzatziki and wedges',           tag: FoodTag.veg    },
  { category: 'Starters', name: 'Wing Dynasty',         price: 380,  description: 'House special chicken wings. Served with relish',                               tag: FoodTag.nonveg },
  { category: 'Starters', name: 'Lord of the Platter',  price: 1450, description: '2 pieces of keefta, 1 bomb, 1 pillow, Belgian fries. Served with relish and tzatziki', tag: FoodTag.nonveg },

  // ── Mains ─────────────────────────────────────────────────────────────────
  { category: 'Mains', name: "The Emperor's Seekh",        price: 650,  description: 'Minced chicken skewers slow cooked. Served with pilaf and relish',                   tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Zafani Royal Skewer',        price: 690,  description: 'Minced legume skewers slow cooked. Served with pilaf and relish',                     tag: FoodTag.veg    },
  { category: 'Mains', name: 'Smokey Velvet',              price: 480,  description: 'Pan seared tofu/mushroom in cream sauce. Served with herb rice and relish',            tag: FoodTag.veg    },
  { category: 'Mains', name: 'Polo Velvet',                price: 420,  description: 'Pan seared chicken in cream sauce. Served with herb rice and relish',                  tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Grilled Tofu Steak',         price: 550,  description: 'Marinated and grilled tofu. Served with sautéed vegetables and mash potatoes',        tag: FoodTag.veg    },
  { category: 'Mains', name: 'Grilled Chicken Steak',      price: 480,  description: 'Marinated and grilled chicken. Served with sautéed vegetables and mash',              tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Sweet Soy - Veg',            price: 390,  description: 'Soy marinated tofu cooked and served with herb rice and relish',                       tag: FoodTag.veg    },
  { category: 'Mains', name: 'Sweet Soy - Non Veg',        price: 350,  description: 'Soy marinated chicken cooked and served with herb rice and relish',                    tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Butter Cream - Veg',         price: 390,  description: 'Cooked in butter cream sauce. Served with herb rice and relish',                      tag: FoodTag.veg    },
  { category: 'Mains', name: 'Butter Cream - Non Veg',     price: 350,  description: 'Cooked in butter cream sauce. Served with herb rice and relish',                      tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Iranian Pizza - Veg',        price: 340,  description: 'Classic Iranian style pizza with spices and herbs',                                    tag: FoodTag.veg    },
  { category: 'Mains', name: 'Iranian Pizza - Non Veg',    price: 320,  description: 'Classic Iranian style pizza with spices and herbs',                                    tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Iranian Pasta - Veg',        price: 360,  description: 'Traditional Iranian pasta with spice and herbs',                                       tag: FoodTag.veg    },
  { category: 'Mains', name: 'Iranian Pasta - Non Veg',    price: 340,  description: 'Traditional Iranian pasta with spice and herbs',                                       tag: FoodTag.nonveg },
  { category: 'Mains', name: 'Ribseye BBQ',                price: 1150, description: 'Mutton rib steak slow cooked. Served with grilled vegetables and mash',               tag: FoodTag.nonveg },
  { category: 'Mains', name: 'The Whole Cluck',            price: 985,  description: 'Whole chicken slow roasted. Served with grilled vegetables and mash',                  tag: FoodTag.nonveg },

  // ── Desserts ───────────────────────────────────────────────────────────────
  { category: 'Desserts', name: 'Affogatto',                       price: 285, description: 'House made ice cream with shot of espresso',                                       tag: FoodTag.veg    },
  { category: 'Desserts', name: 'Baklava Cheese Cake',             price: 380, description: 'Homage to baklava with a twist of cheesecake',                                     tag: FoodTag.veg    },
  { category: 'Desserts', name: 'Tiramisu',                        price: 395, description: 'The Italian beloved',                                                              tag: FoodTag.nonveg },
  { category: 'Desserts', name: 'Greek Cheese Blanket',            price: 320, description: 'Thick rich milk reduced and chilled served with sweetened nuts and pistachio',     tag: FoodTag.veg    },
  { category: 'Desserts', name: 'Banana Cake with Chai Ice Cream', price: 290, description: 'Soft, buttery banana cake served with creamy chai infused ice cream',              tag: FoodTag.veg    },

  // ── Coffee ─────────────────────────────────────────────────────────────────
  { category: 'Coffee', name: 'Espresso - Single',       price: 110, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Espresso - Double',       price: 130, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Americano',               price: 145, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'American Cold',           price: 150, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Classic',         price: 225, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Pistachio',       price: 285, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Fig and Honey',   price: 375, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Salted Caramel',  price: 280, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Brown Butter',    price: 280, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Tiramisu',        price: 345, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Cappuccino - Classic',    price: 210, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Cappuccino - Cinnamon',   price: 230, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Mocha',                   price: 245, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Classic - Cold',         price: 225, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Pistachio - Cold',       price: 285, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Fig and Honey - Cold',   price: 375, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Salted Caramel - Cold',  price: 280, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Brown Butter - Cold',    price: 280, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Latte - Tiramisu - Cold',        price: 345, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Cappuccino - Classic - Cold',    price: 210, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Cappuccino - Cinnamon - Cold',   price: 230, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Mocha - Cold',                   price: 245, description: '', tag: FoodTag.veg },
  { category: 'Coffee', name: 'Pistachio Shakerato',     price: 200, description: '', tag: FoodTag.veg },

  // ── Cold Brew ──────────────────────────────────────────────────────────────
  { category: 'Cold Brew', name: 'Cold Brew - Mandarin Man',  price: 220, description: '', tag: FoodTag.veg },
  { category: 'Cold Brew', name: 'Cold Brew - Fig and Honey', price: 240, description: '', tag: FoodTag.veg },
  { category: 'Cold Brew', name: 'Cold Brew - Cranberry',     price: 210, description: '', tag: FoodTag.veg },
  { category: 'Cold Brew', name: 'Cold Brew - Pomegranate',   price: 210, description: '', tag: FoodTag.veg },

  // ── Matcha Hot ─────────────────────────────────────────────────────────────
  { category: 'Matcha - Hot', name: 'Matcha Hot - Classic',         price: 215, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Hot', name: 'Matcha Hot - Pistachio',       price: 290, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Hot', name: 'Matcha Hot - Salted Caramel',  price: 275, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Hot', name: 'Matcha Hot - Brown Butter',    price: 285, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Hot', name: 'Matcha Hot - Almond',          price: 295, description: '', tag: FoodTag.veg },

  // ── Matcha Cold ────────────────────────────────────────────────────────────
  { category: 'Matcha - Cold', name: 'Matcha Cold - Classic',               price: 215, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Cold', name: 'Matcha Cold - Iced Orange Creamsicle', price: 320, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Cold', name: 'Matcha Cold - Pistachio',             price: 290, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Cold', name: 'Matcha Cold - Salted Caramel',        price: 275, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Cold', name: 'Matcha Cold - Brown Butter',          price: 285, description: '', tag: FoodTag.veg },
  { category: 'Matcha - Cold', name: 'Matcha Cold - Almond',                price: 295, description: '', tag: FoodTag.veg },

  // ── Tea ────────────────────────────────────────────────────────────────────
  { category: 'Tea', name: 'Masala Tea',    price: 135, description: '', tag: FoodTag.veg },
  { category: 'Tea', name: 'First Flush',   price: 185, description: '', tag: FoodTag.veg },
  { category: 'Tea', name: 'Earl Grey',     price: 165, description: '', tag: FoodTag.veg },
  { category: 'Tea', name: 'Honey Thyme',   price: 175, description: '', tag: FoodTag.veg },
  { category: 'Tea', name: "Emperor's Tea", price: 125, description: '', tag: FoodTag.veg },
  { category: 'Tea', name: 'Lemon Ginger',  price: 155, description: '', tag: FoodTag.veg },

  // ── Hot Chocolate ──────────────────────────────────────────────────────────
  { category: 'Hot Chocolate', name: 'Noir Velvet',  price: 265, description: '', tag: FoodTag.veg },
  { category: 'Hot Chocolate', name: 'Dolce Drama',  price: 285, description: '', tag: FoodTag.veg },

  // ── Iced Tea ───────────────────────────────────────────────────────────────
  { category: 'Iced Tea', name: 'Iced Tea - Mandarin Brew', price: 275, description: '', tag: FoodTag.veg },
  { category: 'Iced Tea', name: 'Iced Tea - Cranberry',     price: 275, description: '', tag: FoodTag.veg },
  { category: 'Iced Tea', name: 'Iced Tea - Pomegranate',   price: 275, description: '', tag: FoodTag.veg },

  // ── Refreshers ─────────────────────────────────────────────────────────────
  { category: 'Refreshers', name: 'Agave Picante',    price: 380, description: '', tag: FoodTag.veg },
  { category: 'Refreshers', name: 'Cranberry Fizz',   price: 280, description: '', tag: FoodTag.veg },
  { category: 'Refreshers', name: 'Pomegranate Fizz', price: 280, description: '', tag: FoodTag.veg },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
async function upsertOwner(): Promise<string> {
  let authId: string;
  try {
    const existing = await findAuthUserByEmail(OWNER.email);
    if (existing) {
      authId = existing.id;
      console.log(`    Auth user already exists (${OWNER.email}), reusing`);
    } else {
      const created = await createAuthUser(OWNER.email, OWNER.password, OWNER.name);
      authId = created.id;
      console.log(`    Created auth user: ${OWNER.email}`);
    }
  } catch (err) {
    console.error('    Auth error:', err);
    throw err;
  }

  await prisma.user.upsert({
    where:  { id: authId },
    update: { name: OWNER.name, email: OWNER.email },
    create: { id: authId, name: OWNER.name, email: OWNER.email },
  });

  return authId;
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  console.log('\n🌱  Seeding Filos Dining and Coffee…\n');

  // 1. Restaurant
  console.log('  Creating restaurant…');
  await prisma.restaurant.upsert({
    where:  { id: RESTAURANT_ID },
    update: {},
    create: {
      id:          RESTAURANT_ID,
      name:        'Filos Dining and Coffee',
      address:     '',
      phone:       '',
      email:       OWNER.email,
      currency:    'INR',
      taxRate:     new Prisma.Decimal('0.05'),
      taxInclusive: false,
    },
  });

  // 2. Owner
  console.log('  Creating owner…');
  const ownerId = await upsertOwner();

  await prisma.restaurantUser.upsert({
    where:  { restaurantId_userId: { restaurantId: RESTAURANT_ID, userId: ownerId } },
    update: {},
    create: { restaurantId: RESTAURANT_ID, userId: ownerId, role: 'owner', isActive: true },
  });
  console.log(`    ${OWNER.name} (${OWNER.email}) → owner`);

  // 3. Tables
  console.log('\n  Creating tables…');
  for (const t of TABLES) {
    await prisma.table.upsert({
      where:  { restaurantId_name: { restaurantId: RESTAURANT_ID, name: t.name } },
      update: {},
      create: { restaurantId: RESTAURANT_ID, name: t.name, capacity: t.capacity, isActive: true },
    });
    console.log(`    ${t.name} (${t.section}, seats ${t.capacity})`);
  }

  // 4. Menu items
  console.log(`\n  Creating ${MENU_ITEMS.length} menu items…`);
  // Delete existing items for this restaurant first (safe — tables were cleared)
  await prisma.menuItem.deleteMany({ where: { restaurantId: RESTAURANT_ID } });
  await prisma.menuItem.createMany({
    data: MENU_ITEMS.map((item, i) => ({
      restaurantId: RESTAURANT_ID,
      name:         item.name,
      category:     item.category,
      price:        new Prisma.Decimal(item.price),
      description:  item.description,
      isAvailable:  true,
      tag:          item.tag,
      sortOrder:    i,
    })),
    skipDuplicates: true,
  });
  console.log(`    ✓ ${MENU_ITEMS.length} items seeded`);

  // 5. Fresh Garden Broth recipe
  const gardenBroth = await prisma.menuItem.findFirst({
    where: { restaurantId: RESTAURANT_ID, name: 'Fresh Garden Broth' },
    select: { id: true },
  });
  if (!gardenBroth) throw new Error('Fresh Garden Broth menu item was not created');

  console.log('\n  Creating Fresh Garden Broth ingredients…');
  for (const ingredient of FRESH_GARDEN_BROTH_INGREDIENTS) {
    const inventoryItem = await prisma.inventoryItem.upsert({
      where: {
        restaurantId_name: { restaurantId: RESTAURANT_ID, name: ingredient.name },
      },
      update: { unit: ingredient.unit, isActive: true },
      create: {
        restaurantId: RESTAURANT_ID,
        name: ingredient.name,
        unit: ingredient.unit,
      },
    });

    await prisma.recipe.upsert({
      where: {
        restaurantId_menuItemId_inventoryItemId: {
          restaurantId: RESTAURANT_ID,
          menuItemId: gardenBroth.id,
          inventoryItemId: inventoryItem.id,
        },
      },
      update: {
        quantityRequiredPerUnit: new Prisma.Decimal(ingredient.quantity),
      },
      create: {
        restaurantId: RESTAURANT_ID,
        menuItemId: gardenBroth.id,
        inventoryItemId: inventoryItem.id,
        quantityRequiredPerUnit: new Prisma.Decimal(ingredient.quantity),
      },
    });
  }
  console.log(`    ✓ ${FRESH_GARDEN_BROTH_INGREDIENTS.length} ingredients seeded`);

  // 6. Affogatto recipe
  const affogatto = await prisma.menuItem.findFirst({
    where: { restaurantId: RESTAURANT_ID, name: 'Affogatto' },
    select: { id: true },
  });
  if (!affogatto) throw new Error('Affogatto menu item was not created');

  console.log('\n  Creating Affogatto ingredients…');
  for (const ingredient of AFFOGATTO_INGREDIENTS) {
    const inventoryItem = await prisma.inventoryItem.upsert({
      where: {
        restaurantId_name: { restaurantId: RESTAURANT_ID, name: ingredient.name },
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

    await prisma.recipe.upsert({
      where: {
        restaurantId_menuItemId_inventoryItemId: {
          restaurantId: RESTAURANT_ID,
          menuItemId: affogatto.id,
          inventoryItemId: inventoryItem.id,
        },
      },
      update: {
        quantityRequiredPerUnit: new Prisma.Decimal(ingredient.quantity),
      },
      create: {
        restaurantId: RESTAURANT_ID,
        menuItemId: affogatto.id,
        inventoryItemId: inventoryItem.id,
        quantityRequiredPerUnit: new Prisma.Decimal(ingredient.quantity),
      },
    });
  }
  console.log(`    ✓ ${AFFOGATTO_INGREDIENTS.length} ingredients seeded`);

  // Summary
  console.log('\n' + '─'.repeat(60));
  console.log('  ✅  SEED COMPLETE');
  console.log('─'.repeat(60));
  console.log(`  Restaurant : Filos Dining and Coffee`);
  console.log(`  Owner      : ${OWNER.name}`);
  console.log(`  Login      : ${OWNER.email}`);
  console.log(`  Password   : ${OWNER.password}`);
  console.log(`  Tables     : ${TABLES.length} (I1–I8 indoor, O1–O3 outdoor)`);
  console.log(`  Menu items : ${MENU_ITEMS.length}`);
  console.log('─'.repeat(60) + '\n');
}

main()
  .catch((err) => { console.error('Seed failed:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
