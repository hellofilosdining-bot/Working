import { Worker, type Job } from 'bullmq';
import IORedis from 'ioredis';
import { createTransport } from 'nodemailer';
import { config } from '../config.js';
import type { EmailNotificationPayload } from '../lib/queue.js';
import {
  backgroundJobsTotal,
  backgroundJobDuration,
} from '../lib/metrics.js';

export function startEmailWorker(redisUrl: string): Worker<EmailNotificationPayload> {
  const connection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });

  const worker = new Worker<EmailNotificationPayload>(
    'email-notifications',
    async (job: Job<EmailNotificationPayload>) => {
      const end = backgroundJobDuration.startTimer({ queue: 'email-notifications' });

      try {
        if (!config.SMTP_HOST) {
          console.warn('[worker:email] SMTP not configured — discarding job');
          return;
        }

        const transport = createTransport({
          host: config.SMTP_HOST,
          port: config.SMTP_PORT,
          secure: config.SMTP_SECURE === 'true',
          auth: config.SMTP_USER
            ? { user: config.SMTP_USER, pass: config.SMTP_PASS }
            : undefined,
        });

        await transport.sendMail({
          from: config.SMTP_FROM,
          to:      job.data.to,
          subject: job.data.subject,
          html:    job.data.html,
        });

        console.info(`[worker:email] sent email to=${job.data.to} subject="${job.data.subject}"`);
      } finally {
        end();
      }
    },
    {
      connection,
      concurrency: 5,
    },
  );

  worker.on('completed', (job) => {
    backgroundJobsTotal.inc({ queue: 'email-notifications', outcome: 'completed' });
    console.info(`[worker:email] job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    backgroundJobsTotal.inc({ queue: 'email-notifications', outcome: 'failed' });
    console.error(`[worker:email] job ${job?.id} failed (attempt ${job?.attemptsMade}): ${err.message}`);
  });

  worker.on('error', (err) => {
    console.error('[worker:email] worker error:', err.message);
  });

  return worker;
}
