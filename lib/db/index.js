import "server-only";
import { PrismaClient } from "@prisma/client";
import { env } from "@/lib/env";

/**
 * Prisma client singleton. In development, Next.js hot reloading would
 * otherwise create a new connection pool on every change.
 */
const globalForPrisma = globalThis;

export const db =
  globalForPrisma.__paysurePrisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") globalForPrisma.__paysurePrisma = db;
