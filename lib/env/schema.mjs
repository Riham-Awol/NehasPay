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
    /**
     * Deployment environment. Separate from NODE_ENV, which is "production" for
     * every `next build`, including local ones. Production-only safety rules
     * (e.g. real SMTP) key off APP_ENV.
     */
    APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
    DATABASE_URL: postgresUrl,
    /** HMAC key for session / email / reset / invitation token hashes. */
    AUTH_SECRET: z
      .string({ required_error: "is required (generate with: openssl rand -base64 32)" })
      .min(32, "must be at least 32 characters"),
    REDIS_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .url()
        .refine((v) => /^rediss?:\/\//.test(v), "must start with redis:// or rediss://")
        .optional(),
    ),
    /**
     * console — print emails to the server log (development)
     * file    — write emails as JSON to MAIL_OUTBOX_DIR (development / E2E tests)
     * memory  — keep emails in memory (unit/integration tests)
     * smtp    — deliver via SMTP_URL (production)
     */
    MAIL_TRANSPORT: z.enum(["console", "file", "memory", "smtp"]).default("console"),
    MAIL_FROM: z.string().min(3).default("PaySure <no-reply@paysure.local>"),
    MAIL_OUTBOX_DIR: z.string().default(".mail-outbox"),
    SMTP_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .url()
        .refine((v) => /^smtps?:\/\//.test(v), "must start with smtp:// or smtps://")
        .optional(),
    ),
    /** Set to "true" only when running behind a proxy that sets X-Forwarded-For. */
    TRUST_PROXY: z.enum(["true", "false"]).default("false"),
    /**
     * PaySure Sandbox test provider. Defaults to enabled everywhere except
     * APP_ENV=production. Sandbox results are always labelled as test data.
     */
    ENABLE_SANDBOX_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),
    /** Provider call timeout in milliseconds. */
    PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === "smtp" && !env.SMTP_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMTP_URL"],
        message: "is required when MAIL_TRANSPORT=smtp",
      });
    }
    const deployed = env.APP_ENV === "staging" || env.APP_ENV === "production";
    if (deployed && env.MAIL_TRANSPORT !== "smtp") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["MAIL_TRANSPORT"],
        message: "must be smtp when APP_ENV is staging or production",
      });
    }
    if (deployed && env.NODE_ENV !== "production") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["NODE_ENV"],
        message: "must be production when APP_ENV is staging or production",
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
