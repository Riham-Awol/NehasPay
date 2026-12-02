import "server-only";
import IORedis from "ioredis";
import { env } from "@/lib/env";

/**
 * Shared Redis connection for BullMQ queues and workers.
 * Returns null when REDIS_URL is not configured so the app keeps running
 * without background processing during early development.
 */
const globalForRedis = globalThis;

export function getRedisConnection() {
  if (!env.REDIS_URL) return null;
  if (!globalForRedis.__paysureRedis) {
    globalForRedis.__paysureRedis = new IORedis(env.REDIS_URL, {
      // Required by BullMQ for blocking commands used by workers.
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
  }
  return globalForRedis.__paysureRedis;
}
