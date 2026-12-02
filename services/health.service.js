import "server-only";
import { db } from "@/lib/db";
import { getRedisConnection } from "@/lib/queue/connection";

/**
 * Infrastructure health checks. Results contain status and latency only —
 * never connection strings, hostnames or error stack traces.
 */

async function timed(fn) {
  const started = performance.now();
  await fn();
  return Math.round(performance.now() - started);
}

export async function checkDatabase() {
  try {
    const latencyMs = await timed(() => db.$queryRaw`SELECT 1`);
    return { status: "up", latencyMs };
  } catch (error) {
    console.error("[health] database check failed:", error.message);
    return { status: "down" };
  }
}

export async function checkRedis() {
  const redis = getRedisConnection();
  if (!redis) return { status: "not_configured" };
  try {
    if (redis.status === "wait") await redis.connect();
    const latencyMs = await timed(() => redis.ping());
    return { status: "up", latencyMs };
  } catch (error) {
    console.error("[health] redis check failed:", error.message);
    return { status: "down" };
  }
}

export async function getSystemHealth() {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);
  // Redis is optional in Phase 1; only the database determines overall health.
  const status = database.status === "up" ? (redis.status === "down" ? "degraded" : "ok") : "down";
  return {
    status,
    timestamp: new Date().toISOString(),
    checks: { database, redis },
  };
}
