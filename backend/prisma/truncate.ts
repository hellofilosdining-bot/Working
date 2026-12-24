/**
 * truncate.ts — Wipes ALL application data from the database.
 *
 * Run from the backend/ directory:
 *   npx dotenv -e ../.env -- npx tsx prisma/truncate.ts
 *
 * What it does:
 *  1. Deletes every row in every application table (child → parent order).
 *  2. Deletes every Supabase Auth user via the Admin API so logins are also cleared.
 *
 * ⚠️  IRREVERSIBLE. Only run this when you want a completely fresh database.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

const prisma = new PrismaClient();

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

async function deleteAllAuthUsers() {
  console.log('  Deleting Supabase Auth users…');
  let page = 1;
  let deleted = 0;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 50 });
    if (error) { console.error('  Auth list error:', error.message); break; }
    if (!data.users.length) break;

    for (const u of data.users) {
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(u.id);
      if (delErr) console.warn(`    Could not delete auth user ${u.email}: ${delErr.message}`);
      else deleted++;
    }

    if (data.users.length < 50) break;
    page++;
  }
  console.log(`  ✓ Deleted ${deleted} auth user(s)`);
}

async function main() {
  console.log('\n🗑️  Truncating ALL database tables…\n');
  console.log('  ⚠️  This is irreversible!\n');

  // ── Delete in child → parent order to avoid FK violations ──────────────────

  // Financial & audit
  await prisma.financialLedger.deleteMany();
  await prisma.auditLog.deleteMany();

  // Salary
  await prisma.salaryRecord.deleteMany();
  await prisma.staff.deleteMany();

  // Notifications
  await prisma.notification.deleteMany();

  // Closing
  await prisma.closingSession.deleteMany();
  await prisma.dailyClosing.deleteMany();

  // Inventory usage & logs
  await prisma.orderInventoryUsage.deleteMany();
  await prisma.wastageLog.deleteMany();
  await prisma.processingLog.deleteMany();
  await prisma.inventoryAdjustment.deleteMany();

  // Orders
  await prisma.orderItem.deleteMany();
  await prisma.orderBatch.deleteMany();
  await prisma.order.deleteMany();

  // Net inventory & batches
  await prisma.netInventory.deleteMany();
  await prisma.inventoryBatch.deleteMany();

  // Recipes & menu
  await prisma.recipe.deleteMany();
  await prisma.menuItem.deleteMany();

  // Inventory items
  await prisma.inventoryItem.deleteMany();

  // Tables & config
  await prisma.table.deleteMany();
  await prisma.restaurantConfig.deleteMany();

  // Users & restaurants
  await prisma.restaurantUser.deleteMany();
  await prisma.user.deleteMany();
  await prisma.restaurant.deleteMany();

  console.log('  ✓ All application tables cleared');

  // Delete Supabase Auth users
  await deleteAllAuthUsers();

  console.log('\n✅  Database is now empty and ready for new seed data.\n');
}

main()
  .catch((err) => { console.error('\n❌  Truncate failed:', err); process.exit(1); })
  .finally(() => prisma.$disconnect());
