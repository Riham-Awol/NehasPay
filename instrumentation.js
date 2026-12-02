/**
 * Runs once when the Next.js server boots. Validates the environment so a
 * misconfigured deployment fails at startup instead of on the first request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./lib/env");
  }
}
