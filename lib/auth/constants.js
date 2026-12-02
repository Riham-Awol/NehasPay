/**
 * Edge-safe auth constants (used by middleware — no Node or DB imports).
 * `__Host-` prefix in production: the cookie must be Secure, host-only and
 * path=/, so it can't be set by subdomains or over plain HTTP.
 */
export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-paysure_session" : "paysure_session";

export const AUTH_ROUTES = Object.freeze({
  signIn: "/login",
  signUp: "/register",
  afterSignIn: "/dashboard",
  onboarding: "/onboarding",
});

/** Page prefixes that require a session cookie (checked optimistically in middleware). */
export const PROTECTED_PREFIXES = Object.freeze(["/dashboard", "/onboarding"]);

export const PATHNAME_HEADER = "x-paysure-pathname";
