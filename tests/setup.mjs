import { afterAll, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { getMemoryOutbox } from "@/lib/mail";
import { resetRateLimits } from "@/lib/security/rate-limit";

beforeEach(async () => {
  await resetRateLimits();
});

afterAll(async () => {
  getMemoryOutbox().length = 0;
  await db.$disconnect();
});
