import "server-only";
import { formatEnvErrors, serverSchema } from "./schema.mjs";

/**
 * Validated server environment. Importing this module fails fast with a
 * readable error if configuration is missing or malformed.
 * Server-only: secrets must never be bundled for the browser.
 */
function loadServerEnv() {
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment variables:\n${formatEnvErrors(parsed.error)}`);
  }
  return Object.freeze(parsed.data);
}

export const env = loadServerEnv();
export { publicEnv } from "./public";
