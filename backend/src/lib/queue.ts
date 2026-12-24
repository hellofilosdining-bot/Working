import IORedis from 'ioredis';
import { Queue, Worker, type Job } from 'bullmq';
import { config } from '../config.js';

// ── Job payload types ──────────────────────────────────────────────────────

export interface ReportPrewarmPayload {
  restaurantId: string;
  restaurantName: string;
  currency: string;
  from: string;
  to: string;
}

export interface EmailNotificationPayload {
  to: string;
  subject: string;
  html: string;
}

// ── BullMQ Redis connection factory ───────────────────────────────────────
// BullMQ requires maxRetriesPerRequest: null and enableReadyCheck: false on
// its ioredis connections. We create separate connections from the shared
// getRedis() client to avoid interfering with its retry/queue settings.

function makeBullMQConnection(): IORedis | null {
  if (!config.REDIS_URL) return null;
  return new IORedis(config.REDIS_URL, {
    maxRetriesPerRequest: null,   // Required by BullMQ
    enableReadyCheck: false,      // Required by BullMQ
    lazyConnect: false,
  });
}

// ── Queue singletons ─────────────────────────────────────────────────────

let reportQueue:  Queue<ReportPrewarmPayload>     | null = null;
let emailQueue:   Queue<EmailNotificationPayload> | null = null;

let _workers: Worker[] = [];

export function getReportQueue():  Queue<ReportPrewarmPayload>     | null { return reportQueue;  }
export function getEmailQueue():   Queue<EmailNotificationPayload> | null { return emailQueue;   }

// ── Init ──────────────────────────────────────────────────────────────────

export function initQueues(): void {
  if (!config.REDIS_URL) {
    console.warn('[queue] REDIS_URL not set — background queues disabled; jobs run inline');
    return;
  }

  const qConn = makeBullMQConnection()!;

  reportQueue = new Queue<ReportPrewarmPayload>('report-prewarm', {
    connection: qConn,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 10_000 },
      removeOnComplete: { count: 50 },
      removeOnFail: { count: 100 },
    },
  });

  emailQueue = new Queue<EmailNotificationPayload>('email-notifications', {
    connection: makeBullMQConnection()!,
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 5_000 },
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  });

  console.info('[queue] BullMQ queues initialized: report-prewarm, email-notifications');
}

// ── Worker registration (called once in server.ts) ────────────────────────

export function registerWorkers(workers: Worker[]): void {
  _workers = workers;
}

// ── Shutdown ─────────────────────────────────────────────────────────────

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([
    ...(_workers.map(w => w.close())),
    reportQueue?.close(),
    emailQueue?.close(),
  ]);
}

// ── Helper: enqueue or run inline ────────────────────────────────────────
// When Redis is unavailable, run fn() immediately so the caller's behaviour
// is unchanged (graceful degradation from queued → inline execution).

export async function enqueueOrRun<T>(
  queue: Queue | null,
  jobName: string,
  payload: unknown,
  fallback: () => Promise<T>,
): Promise<void> {
  if (queue) {
    await queue.add(jobName, payload);
  } else {
    await fallback().catch(err =>
      console.error(`[queue] inline fallback for ${jobName} failed:`, err)
    );
  }
}
