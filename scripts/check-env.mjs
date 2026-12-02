#!/usr/bin/env node
/**
 * Validates environment variables from .env / .env.local without starting
 * the app. Prints variable NAMES only — never values.
 *   npm run env:check
 */
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { clientSchema, formatEnvErrors, serverSchema } from "../lib/env/schema.mjs";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) loadEnvFile(file); // earlier files win (existing keys are not overwritten)
}

let ok = true;
for (const [label, schema] of [
  ["server", serverSchema],
  ["public", clientSchema],
]) {
  const result = schema.safeParse(process.env);
  if (result.success) {
    console.log(`✓ ${label} environment is valid`);
  } else {
    ok = false;
    console.error(`✗ ${label} environment is invalid:\n${formatEnvErrors(result.error)}`);
  }
}

const optional = { REDIS_URL: "queues disabled", AUTH_SECRET: "auth not yet configured" };
for (const [name, note] of Object.entries(optional)) {
  if (!process.env[name]) console.warn(`! ${name} is not set (${note})`);
}

process.exit(ok ? 0 : 1);
