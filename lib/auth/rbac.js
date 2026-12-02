import "server-only";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { hasPermission } from "./guard";
import { getRequestMetadata, getTenantContext } from "./session";

/**
 * RBAC "middleware" for server actions and route handlers.
 *
 * Every mutation goes through one of these wrappers, which:
 *   1. resolve the session + tenant context from the cookie (never from input),
 *   2. reject unauthenticated callers (401) and callers lacking the
 *      permission key (403) before any business logic runs,
 *   3. map typed errors to safe responses and log unexpected ones.
 * Services re-check permissions themselves (defence in depth).
 */

const GENERIC_ERROR = "Something went wrong. Please try again.";

export function toActionError(error) {
  if (error instanceof AppError) {
    return { ok: false, code: error.code, message: error.message, fieldErrors: error.fieldErrors };
  }
  console.error("[action] unexpected error:", error);
  return { ok: false, code: "INTERNAL", message: GENERIC_ERROR };
}

/**
 * @param {string | null} permission  required permission key (null = any signed-in user)
 * @param {(ctx: import("@/types").TenantContext, meta: { ipAddress: string, userAgent: string|null }) => Promise<any>} fn
 * @param {{ requireBusiness?: boolean }} [options]
 */
export async function runAction(permission, fn, { requireBusiness = true } = {}) {
  const ctx = await getTenantContext();
  if (!ctx) {
    return {
      ok: false,
      code: "UNAUTHENTICATED",
      message: "Your session has expired. Please sign in again.",
    };
  }
  if (requireBusiness && !ctx.business) {
    return { ok: false, code: "NO_ACTIVE_BUSINESS", message: "Select a business to continue." };
  }
  if (permission && !hasPermission(ctx, permission)) {
    return { ok: false, code: "FORBIDDEN", message: "You don't have permission to do that." };
  }
  try {
    const meta = await getRequestMetadata();
    const result = await fn(ctx, meta);
    return { ok: true, ...(result ?? {}) };
  } catch (error) {
    unstable_rethrow(error); // let redirect()/notFound() propagate
    return toActionError(error);
  }
}

/**
 * CSRF defence for cookie-authenticated, state-changing route handlers (in
 * addition to SameSite=Lax cookies): the browser-sent Origin must match the
 * host the request was made to. Requests without an Origin are refused.
 */
export function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const forwardedHost = env.TRUST_PROXY === "true" ? request.headers.get("x-forwarded-host") : null;
  const host = forwardedHost ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Route-handler wrapper: `export const GET = withApiPermission("members:read", async (req, ctx) => ...)`. */
export function withApiPermission(permission, handler) {
  return async function guardedHandler(request, routeContext) {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !isSameOrigin(request)) {
      return NextResponse.json({ error: "cross_origin_request_blocked" }, { status: 403 });
    }
    const ctx = await getTenantContext();
    if (!ctx) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    if (!ctx.business) return NextResponse.json({ error: "no_active_business" }, { status: 403 });
    if (permission && !hasPermission(ctx, permission)) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    try {
      return await handler(request, ctx, routeContext);
    } catch (error) {
      if (error instanceof AppError) {
        return NextResponse.json(
          { error: error.code, message: error.message },
          { status: error.status },
        );
      }
      console.error("[api] unexpected error:", error);
      return NextResponse.json({ error: "internal" }, { status: 500 });
    }
  };
}
