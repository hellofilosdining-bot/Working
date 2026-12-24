import { Prisma } from '@prisma/client';

const SERIALIZATION_ERROR = '40001';
const MAX_ATTEMPTS = 3;

/**
 * Interactive SERIALIZABLE transactions default to a 5s timeout in Prisma.
 * Order creation resolves recipes and locks one net_inventory row per
 * ingredient over a high-latency (cross-region) database link, and closing /
 * inventory transactions briefly hold locks on the same rows — 5s is not
 * enough. 30s execution / 10s pool-wait keeps these transactions alive
 * without holding locks open indefinitely.
 */
export const SERIALIZABLE_TX_OPTIONS = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  timeout: 30_000,
  maxWait: 10_000,
} as const;


/**
 * Runs fn(), retrying up to MAX_ATTEMPTS times when PostgreSQL raises a
 * serialization failure (SQLSTATE 40001) or Prisma reports P2028 (the
 * interactive transaction was closed — typically a timeout mid-flight).
 * Any other error — including business / validation errors — is re-thrown
 * immediately without retrying.
 *
 * Only SERIALIZABLE transactions can produce 40001, so this wrapper is only
 * meaningful when the caller uses Prisma.TransactionIsolationLevel.Serializable.
 */
export async function withSerializableRetry<T>(fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      const msg = (err instanceof Error ? err.message : '') ?? '';
      const isSerializationFailure =
        (err instanceof Prisma.PrismaClientKnownRequestError &&
          (err.code === 'P2028' ||
            err.meta?.code === SERIALIZATION_ERROR ||
            msg.includes('could not serialize'))) ||
        (err instanceof Prisma.PrismaClientUnknownRequestError &&
          msg.includes('could not serialize'));

      attempt++;
      if (!isSerializationFailure || attempt >= MAX_ATTEMPTS) {
        throw err;
      }
      // Brief exponential back-off: 20 ms, 40 ms before the third attempt.
      await new Promise((r) => setTimeout(r, 20 * attempt));
    }
  }
}
