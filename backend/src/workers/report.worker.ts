import { Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { buildReport } from '../reports/reports.analytics.js';
import { callClaude }  from '../reports/reports.ai.js';
import { reportCache } from '../reports/reports.cache.js';
import type { ReportPrewarmPayload } from '../lib/queue.js';
import {
  backgroundJobsTotal,
  backgroundJobDuration,
} from '../lib/metrics.js';

export function startReportWorker(redisUrl: string): Worker<ReportPrewarmPayload> {
  const connection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });

  const worker = new Worker<ReportPrewarmPayload>(
    'report-prewarm',
    async (job: Job<ReportPrewarmPayload>) => {
      const { restaurantId, restaurantName, currency, from, to } = job.data;
      const end = backgroundJobDuration.startTimer({ queue: 'report-prewarm' });

      try {
        const report = await buildReport(
          restaurantId, from, to,
          'system', restaurantName, currency,
          false, callClaude,
        );
        await reportCache.set(restaurantId, from, to, false, report);
        console.info(`[worker:report] cache warmed for restaurant=${restaurantId} range=${from}→${to}`);
      } finally {
        end();
      }
    },
    {
      connection,
      concurrency: 2,  // warm 2 restaurants at a time — DB pool safe
    },
  );

  worker.on('completed', (job) => {
    backgroundJobsTotal.inc({ queue: 'report-prewarm', outcome: 'completed' });
    console.info(`[worker:report] job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    backgroundJobsTotal.inc({ queue: 'report-prewarm', outcome: 'failed' });
    console.error(`[worker:report] job ${job?.id} failed (attempt ${job?.attemptsMade}): ${err.message}`);
  });

  worker.on('error', (err) => {
    console.error('[worker:report] worker error:', err.message);
  });

  return worker;
}
