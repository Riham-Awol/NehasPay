import "server-only";
import { AUTH_ENABLED } from "./config";

/**
 * Returns the signed-in user or null. Phase 2 replaces the body with
 * `const session = await auth(); return session?.user ?? null;`.
 * All server code should call this helper instead of Auth.js directly.
 */
export async function getCurrentUser() {
  if (!AUTH_ENABLED) return null;
  return null;
}
