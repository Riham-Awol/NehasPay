#!/usr/bin/env node
/**
 * Prepares the TEST database: applies migrations, wipes all rows and seeds
 * RBAC reference data. Refuses to run unless TEST_DATABASE_URL points at a
 * database whose name contains "test" and differs from DATABASE_URL.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { seedRbac } from "../prisma/seed.mjs";

export async function prepareTestDatabase() {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) loadEnvFile(file);
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set (see .env.example).");
  const dbName = new URL(url).pathname.slice(1);
  if (!/test/i.test(dbName) || url === process.env.DATABASE_URL) {
    throw new Error(
      `Refusing to wipe "${dbName}": TEST_DATABASE_URL must be a dedicated *test* database.`,
    );
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url },
  });

  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    const tables = await prisma.$queryRaw`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    if (tables.length) {
      const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
      await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
    }
    await seedRbac(prisma);
  } finally {
    await prisma.$disconnect();
  }
  return dbName;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  prepareTestDatabase()
    .then((name) => console.log(`✓ Test database "${name}" migrated, wiped and seeded`))
    .catch((e) => {
      console.error(`✗ ${e.message}`);
      process.exit(1);
    });
}
