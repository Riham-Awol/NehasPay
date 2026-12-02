#!/usr/bin/env node
/**
 * Verifies the PostgreSQL connection using DATABASE_URL.
 *   npm run db:check
 */
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) loadEnvFile(file);
}

if (!process.env.DATABASE_URL) {
  console.error("✗ DATABASE_URL is not set. Copy .env.example to .env first.");
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const started = Date.now();
  const [{ version }] = await prisma.$queryRaw`SELECT version()`;
  const migrations = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL
  `.catch(() => [{ count: 0 }]);
  console.log(`✓ Connected to PostgreSQL in ${Date.now() - started}ms`);
  console.log(`  ${version.split(",")[0]}`);
  console.log(`  Applied migrations: ${migrations[0].count}`);
} catch (error) {
  console.error("✗ Could not connect to PostgreSQL:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
