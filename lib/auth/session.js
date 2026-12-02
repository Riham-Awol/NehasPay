import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "@/lib/env";
import { getRequestMeta } from "@/lib/security/request";
import { validateSessionToken } from "@/services/session.service";
import { resolveTenantContext } from "@/services/tenant.service";
import { AUTH_ROUTES, PATHNAME_HEADER, SESSION_COOKIE_NAME } from "./constants";

/**
 * Next.js glue between cookies and the session/tenant services.
 * `cache` dedupes work within a single request (layout + page + actions).
 */

export const getCurrentSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return validateSessionToken(token);
});

/** @returns {Promise<import("@/types").TenantContext | null>} */
export const getTenantContext = cache(async () => {
  const current = await getCurrentSession();
  return current ? resolveTenantContext(current) : null;
});

export async function getCurrentUser() {
  return (await getCurrentSession())?.user ?? null;
}

export async function getRequestMetadata() {
  return getRequestMeta(await headers());
}

async function loginRedirect() {
  const pathname = (await headers()).get(PATHNAME_HEADER);
  const next = pathname && pathname.startsWith("/") ? `?next=${encodeURIComponent(pathname)}` : "";
  redirect(`${AUTH_ROUTES.signIn}${next}`);
}

/** For pages: returns the session or redirects to /login. */
export async function requireSession() {
  const current = await getCurrentSession();
  if (!current) await loginRedirect();
  return current;
}

/**
 * For pages: returns the tenant context, redirecting to /login without a
 * session and to /onboarding when the user has no usable business.
 */
export async function requireTenantContext({ allowNoBusiness = false } = {}) {
  const ctx = await getTenantContext();
  if (!ctx) await loginRedirect();
  if (!ctx.business && !allowNoBusiness) redirect(AUTH_ROUTES.onboarding);
  return ctx;
}

export async function setSessionCookie(token, expiresAt) {
  (await cookies()).set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
}

export async function getSessionCookie() {
  return (await cookies()).get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function clearSessionCookie() {
  (await cookies()).delete({ name: SESSION_COOKIE_NAME, path: "/" });
}
