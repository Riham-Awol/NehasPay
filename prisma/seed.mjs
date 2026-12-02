#!/usr/bin/env node
/**
 * Idempotent reference-data seed: syncs the RBAC catalogue from
 * lib/auth/permissions.js into the database. Safe to run on every deploy.
 *   npm run db:seed
 * Contains no demo users or fake business data.
 */
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { PrismaClient } from "@prisma/client";
import { PERMISSION_CATALOGUE, SYSTEM_ROLES } from "../lib/auth/permissions.js";

if (!process.env.DATABASE_URL) {
  for (const file of [".env.local", ".env"]) if (existsSync(file)) loadEnvFile(file);
}

const prisma = new PrismaClient();

export async function seedRbac(client = prisma) {
  await client.$transaction(async (tx) => {
    for (const p of PERMISSION_CATALOGUE) {
      await tx.permission.upsert({
        where: { key: p.key },
        update: { name: p.name, description: p.description, group: p.group },
        create: p,
      });
    }
    const permissions = await tx.permission.findMany({ select: { id: true, key: true } });
    const idByKey = new Map(permissions.map((p) => [p.key, p.id]));

    for (const role of SYSTEM_ROLES) {
      const saved = await tx.role.upsert({
        where: { key: role.key },
        update: { name: role.name, description: role.description, rank: role.rank, isSystem: true },
        create: {
          key: role.key,
          name: role.name,
          description: role.description,
          rank: role.rank,
          isSystem: true,
        },
      });
      // Replace the role's permission set with exactly the catalogue's.
      await tx.rolePermission.deleteMany({ where: { roleId: saved.id } });
      await tx.rolePermission.createMany({
        data: role.permissions.map((key) => ({ roleId: saved.id, permissionId: idByKey.get(key) })),
      });
    }
  });
}

const isCli = import.meta.url === `file://${process.argv[1]}`;
if (isCli) {
  try {
    await seedRbac();
    console.log(
      `✓ Seeded ${PERMISSION_CATALOGUE.length} permissions and ${SYSTEM_ROLES.length} roles`,
    );
  } catch (error) {
    console.error("✗ Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
