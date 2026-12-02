import { clientSchema, formatEnvErrors } from "./schema.mjs";

/**
 * Public (browser-safe) environment. NEXT_PUBLIC_* variables must be
 * referenced explicitly so Next.js can inline them at build time.
 */
const parsed = clientSchema.safeParse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
});

if (!parsed.success) {
  throw new Error(`Invalid public environment variables:\n${formatEnvErrors(parsed.error)}`);
}

export const publicEnv = Object.freeze(parsed.data);
