import "server-only";
import { db } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { passwordChangedEmail, passwordResetEmail, verificationEmail } from "@/lib/mail/templates";
import { AppError, AuthenticationError, RateLimitError, parseOrThrow } from "@/lib/errors";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/lib/security/password";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { generateToken, hashToken } from "@/lib/security/tokens";
import {
  accountSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  profileSchema,
  resetPasswordSchema,
} from "@/lib/validation/auth";
import { businessOnboardingSchema } from "@/lib/validation/business";
import { recordAudit } from "./audit.service";
import { createBusinessRecords } from "./business.service";
import { createSession, revokeAllSessions } from "./session.service";

export const AUTH_POLICY = Object.freeze({
  maxFailedLogins: 5,
  lockoutMs: 15 * 60 * 1000,
  emailTokenTtlMs: 24 * 60 * 60 * 1000,
  resetTokenTtlMs: 60 * 60 * 1000,
});

const INVALID_CREDENTIALS = "Invalid email or password.";
const LINK_INVALID = "This link is invalid or has expired. Please request a new one.";

async function issueEmailVerification(client, user) {
  const token = generateToken();
  await client.emailVerificationToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + AUTH_POLICY.emailTokenTtlMs),
    },
  });
  return token;
}

// ── Registration ────────────────────────────────────────────────────────────

/**
 * Onboarding: creates the user (unverified), their first business with the
 * user as Business Owner, optional receiving account, and emails a
 * verification link. The response is identical whether or not the email is
 * already registered (prevents account enumeration).
 */
export async function registerAccountWithBusiness(input, meta) {
  await enforceRateLimits([{ key: `register:ip:${meta.ipAddress}`, ...LIMITS.registerPerIp }]);
  const account = parseOrThrow(accountSchema, input?.account);
  const business = parseOrThrow(businessOnboardingSchema, input?.business);

  const existing = await db.user.findUnique({ where: { email: account.email } });
  if (existing) {
    if (!existing.emailVerified) await resendVerificationEmail({ email: account.email }, meta);
    await recordAudit({
      actorUserId: existing.id,
      action: "auth.register_duplicate",
      entityType: "User",
      entityId: existing.id,
      meta,
    });
    return { email: account.email };
  }

  const passwordHash = await hashPassword(account.password);
  const { user, token } = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: account.name,
        email: account.email,
        passwordHash,
        passwordChangedAt: new Date(),
      },
    });
    await createBusinessRecords(tx, { userId: user.id, data: business, meta });
    const token = await issueEmailVerification(tx, user);
    await recordAudit(
      {
        actorUserId: user.id,
        action: "auth.registered",
        entityType: "User",
        entityId: user.id,
        meta,
      },
      tx,
    );
    return { user, token };
  });

  await sendMail({ to: user.email, ...verificationEmail({ name: user.name, token }) });
  return { email: user.email };
}

// ── Email verification ─────────────────────────────────────────────────────

export async function verifyEmail(token, meta) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) {
    throw new AppError(LINK_INVALID, { code: "TOKEN_INVALID" });
  }
  const record = await db.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw new AppError(LINK_INVALID, { code: "TOKEN_INVALID" });
  }
  const now = new Date();
  await db.$transaction([
    db.emailVerificationToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    }),
    db.user.update({
      where: { id: record.userId },
      data: { emailVerified: record.user.emailVerified ?? now },
    }),
  ]);
  await recordAudit({
    actorUserId: record.userId,
    action: "auth.email_verified",
    entityType: "User",
    entityId: record.userId,
    meta,
  });
  return { email: record.user.email };
}

/** Always resolves the same way, whether or not the email exists. */
export async function resendVerificationEmail(input, meta) {
  const { email } = parseOrThrow(forgotPasswordSchema, input);
  await enforceRateLimits([
    { key: `verify-resend:email:${email}`, ...LIMITS.verificationResendPerEmail },
    { key: `verify-resend:ip:${meta.ipAddress}`, ...LIMITS.passwordResetPerIp },
  ]);
  const user = await db.user.findUnique({ where: { email } });
  if (user && !user.emailVerified && user.status === "ACTIVE") {
    await db.emailVerificationToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    const token = await issueEmailVerification(db, user);
    await sendMail({ to: user.email, ...verificationEmail({ name: user.name, token }) });
  }
}

// ── Login ──────────────────────────────────────────────────────────────────

/**
 * Verifies credentials and creates a session.
 * Protections: per-IP and per-email rate limits, account lockout after
 * repeated failures, constant-work response for unknown emails, generic
 * error messages, audit logging of every attempt.
 */
export async function login(input, meta) {
  const data = parseOrThrow(loginSchema, input);
  await enforceRateLimits([
    { key: `login:ip:${meta.ipAddress}`, ...LIMITS.loginPerIp },
    { key: `login:email:${data.email}`, ...LIMITS.loginPerEmail },
  ]);

  const user = await db.user.findUnique({ where: { email: data.email } });
  if (!user) {
    await verifyAgainstDummy(data.password);
    await recordAudit({ action: "auth.login_failed", metadata: { reason: "unknown_email" }, meta });
    throw new AuthenticationError(INVALID_CREDENTIALS, "INVALID_CREDENTIALS");
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAudit({
      actorUserId: user.id,
      action: "auth.login_blocked",
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "locked" },
      meta,
    });
    throw new RateLimitError(Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000));
  }

  const valid = await verifyPassword(user.passwordHash, data.password);
  if (!valid) {
    const updated = await db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    });
    const locked = updated.failedLoginAttempts >= AUTH_POLICY.maxFailedLogins;
    if (locked) {
      await db.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: new Date(Date.now() + AUTH_POLICY.lockoutMs) },
      });
    }
    await recordAudit({
      actorUserId: user.id,
      action: locked ? "auth.account_locked" : "auth.login_failed",
      entityType: "User",
      entityId: user.id,
      metadata: { reason: "bad_password" },
      meta,
    });
    throw new AuthenticationError(INVALID_CREDENTIALS, "INVALID_CREDENTIALS");
  }

  if (user.status !== "ACTIVE") {
    throw new AuthenticationError(
      "This account is disabled. Please contact support.",
      "ACCOUNT_DISABLED",
    );
  }
  if (!user.emailVerified) {
    throw new AppError("Please verify your email address before signing in.", {
      code: "EMAIL_NOT_VERIFIED",
      status: 403,
    });
  }

  const firstMembership = await db.membership.findFirst({
    where: { userId: user.id, business: { status: { notIn: ["SUSPENDED", "CLOSED"] } } },
    orderBy: { createdAt: "asc" },
    select: { businessId: true },
  });

  const [{ token, session }] = await Promise.all([
    createSession({
      userId: user.id,
      activeBusinessId: firstMembership?.businessId ?? null,
      ...meta,
    }),
    db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    }),
  ]);
  await recordAudit({
    actorUserId: user.id,
    action: "auth.login_succeeded",
    entityType: "Session",
    entityId: session.id,
    meta,
  });
  return { token, session };
}

// ── Password reset ─────────────────────────────────────────────────────────

/** Always resolves the same way, whether or not the email exists. */
export async function requestPasswordReset(input, meta) {
  const { email } = parseOrThrow(forgotPasswordSchema, input);
  await enforceRateLimits([
    { key: `reset:ip:${meta.ipAddress}`, ...LIMITS.passwordResetPerIp },
    { key: `reset:email:${email}`, ...LIMITS.passwordResetPerEmail },
  ]);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return;

  const token = generateToken();
  await db.$transaction([
    db.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    db.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + AUTH_POLICY.resetTokenTtlMs),
        ipAddress: meta.ipAddress,
      },
    }),
  ]);
  await recordAudit({
    actorUserId: user.id,
    action: "auth.password_reset_requested",
    entityType: "User",
    entityId: user.id,
    meta,
  });
  await sendMail({ to: user.email, ...passwordResetEmail({ name: user.name, token }) });
}

export async function resetPassword(input, meta) {
  const data = parseOrThrow(resetPasswordSchema, input);
  const record = await db.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(data.token) },
    include: { user: true },
  });
  if (
    !record ||
    record.usedAt ||
    record.expiresAt <= new Date() ||
    record.user.status !== "ACTIVE"
  ) {
    throw new AppError(LINK_INVALID, { code: "TOKEN_INVALID" });
  }

  const passwordHash = await hashPassword(data.password);
  const now = new Date();
  await db.$transaction(async (tx) => {
    // Claim the token atomically so concurrent submissions can't both succeed.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) throw new AppError(LINK_INVALID, { code: "TOKEN_INVALID" });
    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: now },
    });
    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        passwordChangedAt: now,
        failedLoginAttempts: 0,
        lockedUntil: null,
        // The reset link was delivered to this inbox, proving ownership.
        emailVerified: record.user.emailVerified ?? now,
      },
    });
    await revokeAllSessions(record.userId, tx);
    await recordAudit(
      {
        actorUserId: record.userId,
        action: "auth.password_reset_completed",
        entityType: "User",
        entityId: record.userId,
        meta,
      },
      tx,
    );
  });
  await sendMail({ to: record.user.email, ...passwordChangedEmail({ name: record.user.name }) });
}

// ── Signed-in account management ───────────────────────────────────────────

export async function changePassword(user, currentSessionId, input, meta) {
  const data = parseOrThrow(changePasswordSchema, input);
  await enforceRateLimits([
    { key: `change-password:user:${user.id}`, limit: 5, windowSeconds: 15 * 60 },
  ]);
  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(record.passwordHash, data.currentPassword))) {
    throw new AppError("Your current password is incorrect.", {
      code: "INVALID_CREDENTIALS",
      fieldErrors: { currentPassword: ["Your current password is incorrect."] },
    });
  }
  const passwordHash = await hashPassword(data.password);
  await db.$transaction([
    db.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordChangedAt: new Date() },
    }),
    db.session.deleteMany({ where: { userId: user.id, NOT: { id: currentSessionId } } }),
  ]);
  await recordAudit({
    actorUserId: user.id,
    action: "auth.password_changed",
    entityType: "User",
    entityId: user.id,
    meta,
  });
  await sendMail({ to: record.email, ...passwordChangedEmail({ name: record.name }) });
}

export async function updateProfile(user, input) {
  const data = parseOrThrow(profileSchema, input);
  return db.user.update({ where: { id: user.id }, data, select: { id: true, name: true } });
}
