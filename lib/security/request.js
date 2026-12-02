import "server-only";
import { env } from "@/lib/env";

/**
 * Extracts client IP and user agent from request headers. X-Forwarded-For is
 * only trusted when TRUST_PROXY=true, otherwise clients could spoof their IP
 * to evade rate limits.
 * @param {Headers} headers
 */
export function getRequestMeta(headers) {
  let ip = null;
  if (env.TRUST_PROXY === "true") {
    ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip");
  }
  return {
    ipAddress: ip || "local",
    userAgent: headers.get("user-agent")?.slice(0, 512) || null,
  };
}
