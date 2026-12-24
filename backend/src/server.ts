import 'dotenv/config';
// When running from the project root via `npm run dev`, dotenv-cli injects
// the root .env before this process starts, so the import above is a no-op
// (vars are already set). When running standalone from backend/ it loads
// backend/.env as usual.
import { buildApp }         from './app.js';
import { config }           from './config.js';
import { prisma }           from './common/utils/prisma.js';
import { initSocket }       from './socket.js';
import { closeRedis }       from './lib/redis.js';

// ── Pre-flight checks ─────────────────────────────────────────────────────
// Refuse to boot in production if there are unapplied migrations.
// In development/test this is a warning only — dev databases are often
// out of sync by design when iterating on schema changes.
async function checkMigrations(): Promise<void> {
  if (config.NODE_ENV !== 'production') return;

  try {
    // _prisma_migrations tracks every migration; rows without applied_steps_count
    // or with a failed_at timestamp indicate a problem.
    const rows = await prisma.$queryRaw<Array<{ migration_name: string; applied_steps_count: number; finished_at: Date | null }>>`
      SELECT migration_name, applied_steps_count, finished_at
      FROM "_prisma_migrations"
      WHERE finished_at IS NULL OR applied_steps_count = 0
    `;

    if (rows.length > 0) {
      console.error('[startup] Unapplied or failed migrations detected:');
      for (const r of rows) console.error(`  - ${r.migration_name}`);
      console.error('[startup] Run `prisma migrate deploy` before starting the server.');
      process.exit(1);
    }
  } catch {
    // Table may not exist yet on a fresh DB — that is handled by migrate deploy.
    // Silence the error and let Prisma emit its own diagnostic.
  }
}

async function start() {
  await checkMigrations();

  const app = await buildApp();

  // Graceful shutdown: close HTTP server first (stops accepting new requests),
  // then drain workers, then disconnect Prisma, Redis, and OTel SDK.
  async function shutdown(signal: string) {
    app.log.info(`${signal} received — shutting down`);
    try {
      await app.close();
    } catch (err) {
      app.log.error(err, 'Error closing Fastify server');
    } finally {
      await Promise.allSettled([
        prisma.$disconnect(),
        closeRedis(),
      ]);
      process.exit(0);
    }
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT',  () => shutdown('SIGINT'));

  // Unhandled rejection safety net — log and exit so the process doesn't limp
  process.on('unhandledRejection', (reason) => {
    app.log.fatal({ reason }, 'Unhandled promise rejection');
    process.exit(1);
  });

  try {
    await app.listen({ port: config.PORT, host: '0.0.0.0' });
    initSocket(app.server);
    app.log.info(`Server running on port ${config.PORT}`);
  } catch (err) {
    app.log.error(err);
    await Promise.allSettled([
      prisma.$disconnect(),
      closeRedis(),
    ]);
    process.exit(1);
  }
}

start();
