import "server-only";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env } from "@/lib/env";

/**
 * Queue registry. Each future module registers its queue name here so
 * producers (API routes, server actions) and workers (separate process —
 * see docs/ARCHITECTURE.md) agree on names and defaults.
 *
 * No queues are consumed in Phase 1; this is the integration point.
 */
export const QUEUE_NAMES = Object.freeze({
  RECEIPT_OCR: "receipt-ocr",
  VERIFICATION: "verification",
  WEBHOOK_DELIVERY: "webhook-delivery",
  USAGE_METERING: "usage-metering",
  EMAIL: "email",
});

export const DEFAULT_JOB_OPTIONS = Object.freeze({
  attempts: 5,
  backoff: { type: "exponential", delay: 2_000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
});

const queues = new Map();

/** Lazily creates (and caches) a queue. Throws if Redis is not configured. */
export function getQueue(name) {
  if (!Object.values(QUEUE_NAMES).includes(name)) {
    throw new Error(`Unknown queue "${name}". Register it in QUEUE_NAMES first.`);
  }
  if (!env.REDIS_URL) {
    throw new Error("REDIS_URL is not configured; background queues are unavailable.");
  }
  if (!queues.has(name)) {
    // BullMQ needs its own connection (no offline-queue restrictions).
    const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
    queues.set(name, new Queue(name, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS }));
  }
  return queues.get(name);
}
