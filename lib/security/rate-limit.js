import "server-only";
import { RateLimitError } from "@/lib/errors";
import { getRedisConnection } from "@/lib/queue/connection";

/**
 * Fixed-window rate limiter. Uses Redis when REDIS_URL is configured (shared
 * across instances); otherwise an in-process Map (single instance only). If
 * Redis is unreachable the limiter falls back to memory rather than failing
 * open with no limit at all.
 */

const memory = new Map();

async function redisIncrement(redis, key, windowSeconds) {
  if (redis.status === "wait") await redis.connect();
  const [[, count], [, ttl]] = await redis.multi().incr(key).ttl(key).exec();
  if (ttl < 0) await redis.expire(key, windowSeconds);
  return { count, resetSeconds: ttl < 0 ? windowSeconds : ttl };
}

function memoryIncrement(key, windowSeconds) {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { count: 1, resetSeconds: windowSeconds };
  }
  entry.count += 1;
  return { count: entry.count, resetSeconds: Math.ceil((entry.resetAt - now) / 1000) };
}

/**
 * @param {string} key      e.g. `login:ip:1.2.3.4`
 * @param {{ limit: number, windowSeconds: number }} options
 * @returns {Promise<{ success: boolean, remaining: number, retryAfter: number }>}
 */
export async function rateLimit(key, { limit, windowSeconds }) {
  const fullKey = `rl:${key}`;
  let result;
  const redis = getRedisConnection();
  if (redis) {
    try {
      result = await redisIncrement(redis, fullKey, windowSeconds);
    } catch (error) {
      console.error("[rate-limit] redis unavailable, using memory:", error.message);
    }
  }
  result ??= memoryIncrement(fullKey, windowSeconds);
  return {
    success: result.count <= limit,
    remaining: Math.max(0, limit - result.count),
    retryAfter: result.resetSeconds,
  };
}

/** Applies several limits; throws RateLimitError if any is exceeded. */
export async function enforceRateLimits(rules) {
  for (const { key, limit, windowSeconds } of rules) {
    const r = await rateLimit(key, { limit, windowSeconds });
    if (!r.success) throw new RateLimitError(r.retryAfter);
  }
}

/** Test helper. */
export async function resetRateLimits() {
  memory.clear();
  const redis = getRedisConnection();
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const keys = await redis.keys("rl:*");
      if (keys.length) await redis.del(...keys);
    } catch {
      /* ignore */
    }
  }
}

/** Central rate-limit policy (attempts per window). */
export const LIMITS = Object.freeze({
  loginPerIp: { limit: 30, windowSeconds: 15 * 60 },
  loginPerEmail: { limit: 10, windowSeconds: 15 * 60 },
  registerPerIp: { limit: 10, windowSeconds: 60 * 60 },
  passwordResetPerIp: { limit: 10, windowSeconds: 60 * 60 },
  passwordResetPerEmail: { limit: 3, windowSeconds: 15 * 60 },
  verificationResendPerEmail: { limit: 3, windowSeconds: 15 * 60 },
  invitesPerBusiness: { limit: 50, windowSeconds: 24 * 60 * 60 },
});
