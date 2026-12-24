import cron from 'node-cron';
import { checkAndSendSalaryAlerts } from '../../staff/staff.service.js';
import { prisma }                   from './prisma.js';
import { buildReport }              from '../../reports/reports.analytics.js';
import { callClaude }               from '../../reports/reports.ai.js';
import { reportCache }              from '../../reports/reports.cache.js';
import { withDistributedLock }      from '../../lib/distributedLock.js';
import { getReportQueue }           from '../../lib/queue.js';

// Enqueue one BullMQ job per restaurant so each prewarm is independently
// retried (with exponential backoff) if it fails. Falls back to inline
// execution when Redis/queues are unavailable.
async function enqueueReportPrewarms() {
  const restaurants = await prisma.restaurant.findMany({
    select: { id: true, name: true, currency: true },
  });

  const to   = new Date().toISOString().split('T')[0];
  const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const queue = getReportQueue();

  for (const r of restaurants) {
    if (queue) {
      await queue.add('prewarm', {
        restaurantId:    r.id,
        restaurantName:  r.name,
        currency:        r.currency ?? 'INR',
        from,
        to,
      }).catch(err => console.error(`[cron] failed to enqueue report prewarm for ${r.id}:`, err));
    } else {
      // Fallback: run inline when BullMQ is not available
      try {
        const report = await buildReport(
          r.id, from, to, 'system', r.name, r.currency ?? 'INR', false, callClaude,
        );
        await reportCache.set(r.id, from, to, false, report);
        console.info(`[cron] inline report cache warmed for ${r.id}`);
      } catch (err) {
        console.error(`[cron] inline report prewarm failed for ${r.id}:`, err);
      }
    }
  }

  if (queue) {
    console.info(`[cron] enqueued report prewarm jobs for ${restaurants.length} restaurants`);
  }
}

export function startCronJobs() {
  // Daily at 08:00 UTC — salary due/overdue alerts.
  // Distributed lock (TTL 5 min) ensures only one instance fires.
  cron.schedule('0 8 * * *', async () => {
    await withDistributedLock('cron:salary-alerts', async () => {
      try {
        await checkAndSendSalaryAlerts();
      } catch (err) {
        console.error('[cron] checkAndSendSalaryAlerts failed:', err);
      }
    }, 5 * 60_000);
  }, { timezone: 'UTC' });

  // Daily at 06:00 UTC — enqueue per-restaurant report prewarm jobs.
  // Each job is independently retried if it fails (BullMQ exponential backoff).
  // TTL 5 min covers the enqueueing loop (fast); actual work runs via workers.
  cron.schedule('0 6 * * *', async () => {
    await withDistributedLock('cron:report-prewarm', async () => {
      try {
        await enqueueReportPrewarms();
      } catch (err) {
        console.error('[cron] enqueueReportPrewarms failed:', err);
      }
    }, 5 * 60_000);
  }, { timezone: 'UTC' });
}
