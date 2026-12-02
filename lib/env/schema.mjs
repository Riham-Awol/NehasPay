import { z } from "zod";

/**
 * Single source of truth for environment variables.
 * Shared by the Next.js runtime (lib/env/index.js) and the CLI checker
 * (scripts/check-env.mjs). Never log values from here — only names.
 */

const emptyToUndefined = (value) => (value === "" ? undefined : value);

const postgresUrl = z
  .string({ required_error: "is required" })
  .url("must be a valid URL")
  .refine((v) => /^postgres(ql)?:\/\//.test(v), "must start with postgresql://");

export const serverSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: postgresUrl,
    AUTH_SECRET: z.preprocess(
      emptyToUndefined,
      z.string().min(32, "must be at least 32 characters").optional(),
    ),
    AUTH_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    REDIS_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .url()
        .refine((v) => /^rediss?:\/\//.test(v), "must start with redis:// or rediss://")
        .optional(),
    ),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.AUTH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["AUTH_SECRET"],
        message: "is required in production",
      });
    }
  });

export const clientSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("PaySure"),
});

/** Formats Zod issues as `NAME: message` lines without exposing values. */
export function formatEnvErrors(error) {
  return error.issues.map((i) => `  • ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
}
