import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

/** 256-bit URL-safe random token. */
export function generateToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Keyed hash stored in the database instead of the raw token. Lookups are by
 * exact hash (unique index), so no timing-sensitive comparison is needed for
 * them; `safeEqual` is provided for any direct comparisons.
 */
export function hashToken(token) {
  return createHmac("sha256", env.AUTH_SECRET).update(token).digest("hex");
}

export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
