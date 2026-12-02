import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { getMemoryOutbox } from "@/lib/mail";
import { hashToken } from "@/lib/security/tokens";
import {
  AUTH_POLICY,
  changePassword,
  login,
  registerAccountWithBusiness,
  requestPasswordReset,
  resendVerificationEmail,
  resetPassword,
  verifyEmail,
} from "@/services/auth.service";
import { validateSessionToken } from "@/services/session.service";
import {
  PASSWORD,
  accountInput,
  businessInput,
  contextForToken,
  createOwner,
  lastToken,
  meta,
  uniqueEmail,
} from "../helpers";

const NEW_PASSWORD = "BrandNewPass99";

describe("registration & onboarding", () => {
  it("creates an unverified user, business, owner membership and receiving account", async () => {
    const email = uniqueEmail("reg");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput({ businessName: "Reg Co" }) },
      meta,
    );
    const user = await db.user.findUnique({
      where: { email },
      include: {
        memberships: {
          include: { role: true, business: { include: { receivingAccounts: true } } },
        },
      },
    });
    expect(user.emailVerified).toBeNull();
    expect(user.memberships).toHaveLength(1);
    expect(user.memberships[0].role.key).toBe("OWNER");
    const business = user.memberships[0].business;
    expect(business).toMatchObject({
      name: "Reg Co",
      country: "ET",
      currency: "ETB",
      plan: "STARTER",
      timezone: "Africa/Addis_Ababa",
    });
    expect(business.receivingAccounts).toHaveLength(1);
    expect(business.receivingAccounts[0].isDefault).toBe(true);
  });

  it("stores an Argon2id hash, never the plain password", async () => {
    const { email } = await createOwner({ label: "hash" });
    const user = await db.user.findUnique({ where: { email } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(user.passwordHash).not.toContain(PASSWORD);
  });

  it("stores only hashes of email tokens", async () => {
    const email = uniqueEmail("tok");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput() },
      meta,
    );
    const token = lastToken(email, "verify-email");
    const rows = await db.emailVerificationToken.findMany({ where: { user: { email } } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(hashToken(token));
    expect(rows[0].tokenHash).not.toBe(token);
  });

  it("rejects weak passwords and invalid business data server-side", async () => {
    await expect(
      registerAccountWithBusiness(
        {
          account: accountInput(uniqueEmail(), { password: "short", confirmPassword: "short" }),
          business: businessInput(),
        },
        meta,
      ),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      registerAccountWithBusiness(
        {
          account: accountInput(uniqueEmail()),
          business: businessInput({ country: "XX", plan: "FREE_FOREVER" }),
        },
        meta,
      ),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      fieldErrors: expect.objectContaining({ country: expect.any(Array) }),
    });
  });

  it("does not reveal whether an email is already registered", async () => {
    const { email } = await createOwner({ label: "dup" });
    const before = await db.business.count();
    const result = await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput({ businessName: "Hijack" }) },
      meta,
    );
    expect(result).toEqual({ email });
    expect(await db.business.count()).toBe(before);
    expect(await db.user.count({ where: { email } })).toBe(1);
  });
});

describe("email verification", () => {
  it("blocks login until the email is verified, then allows it", async () => {
    const email = uniqueEmail("ver");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput() },
      meta,
    );
    await expect(login({ email, password: PASSWORD }, meta)).rejects.toMatchObject({
      code: "EMAIL_NOT_VERIFIED",
    });
    await verifyEmail(lastToken(email, "verify-email"), meta);
    const { token } = await login({ email, password: PASSWORD }, meta);
    expect(await validateSessionToken(token)).not.toBeNull();
  });

  it("verification tokens are single-use", async () => {
    const email = uniqueEmail("once");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput() },
      meta,
    );
    const token = lastToken(email, "verify-email");
    await verifyEmail(token, meta);
    await expect(verifyEmail(token, meta)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
  });

  it("rejects expired and forged verification tokens", async () => {
    const email = uniqueEmail("exp");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput() },
      meta,
    );
    const token = lastToken(email, "verify-email");
    await db.emailVerificationToken.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(verifyEmail(token, meta)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await expect(verifyEmail("forged-token-forged-token-forged", meta)).rejects.toMatchObject({
      code: "TOKEN_INVALID",
    });
  });

  it("resending invalidates the previous link", async () => {
    const email = uniqueEmail("resend");
    await registerAccountWithBusiness(
      { account: accountInput(email), business: businessInput() },
      meta,
    );
    const first = lastToken(email, "verify-email");
    await resendVerificationEmail({ email }, meta);
    const second = lastToken(email, "verify-email");
    expect(second).not.toBe(first);
    await expect(verifyEmail(first, meta)).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    await verifyEmail(second, meta);
  });
});

describe("login protection", () => {
  it("returns the same generic error for unknown email and wrong password", async () => {
    const { email } = await createOwner({ label: "generic" });
    const a = await login({ email: uniqueEmail("nobody"), password: PASSWORD }, meta).catch(
      (e) => e,
    );
    const b = await login({ email, password: "WrongPassword1" }, meta).catch((e) => e);
    expect(a.code).toBe("INVALID_CREDENTIALS");
    expect(b.code).toBe("INVALID_CREDENTIALS");
    expect(a.message).toBe(b.message);
  });

  it(`locks the account after ${AUTH_POLICY.maxFailedLogins} failed attempts, even with the right password`, async () => {
    const { email } = await createOwner({ label: "lock" });
    for (let i = 0; i < AUTH_POLICY.maxFailedLogins; i++) {
      await expect(login({ email, password: "WrongPassword1" }, meta)).rejects.toMatchObject({
        code: "INVALID_CREDENTIALS",
      });
    }
    await expect(login({ email, password: PASSWORD }, meta)).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    const user = await db.user.findUnique({ where: { email } });
    expect(user.lockedUntil.getTime()).toBeGreaterThan(Date.now());
    expect(
      await db.auditLog.count({ where: { actorUserId: user.id, action: "auth.account_locked" } }),
    ).toBe(1);

    // Lock expires → login works again and counters reset.
    await db.user.update({ where: { email }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    await login({ email, password: PASSWORD }, meta);
    expect((await db.user.findUnique({ where: { email } })).failedLoginAttempts).toBe(0);
  });

  it("rate-limits login attempts per email address", async () => {
    const target = uniqueEmail("ratelimited");
    const errors = [];
    for (let i = 0; i < 12; i++) {
      errors.push(
        await login({ email: target, password: "Whatever123" }, meta).catch((e) => e.code),
      );
    }
    expect(errors.slice(0, 10).every((c) => c === "INVALID_CREDENTIALS")).toBe(true);
    expect(errors.slice(10)).toEqual(["RATE_LIMITED", "RATE_LIMITED"]);
  });

  it("rate-limits login attempts per IP across many emails", async () => {
    const ipMeta = { ...meta, ipAddress: "198.51.100.77" };
    const codes = [];
    for (let i = 0; i < 31; i++) {
      codes.push(
        await login({ email: uniqueEmail("spray"), password: "Whatever123" }, ipMeta).catch(
          (e) => e.code,
        ),
      );
    }
    expect(codes.at(-1)).toBe("RATE_LIMITED");
  });
});

describe("password reset", () => {
  it("resets the password, revokes all sessions and burns the token", async () => {
    const { email, token: sessionToken } = await createOwner({ label: "reset" });
    await requestPasswordReset({ email }, meta);
    const resetToken = lastToken(email, "password-reset");

    await resetPassword(
      { token: resetToken, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
      meta,
    );

    expect(await validateSessionToken(sessionToken)).toBeNull();
    await expect(login({ email, password: PASSWORD }, meta)).rejects.toMatchObject({
      code: "INVALID_CREDENTIALS",
    });
    await login({ email, password: NEW_PASSWORD }, meta);
    await expect(
      resetPassword(
        { token: resetToken, password: "AnotherPass123", confirmPassword: "AnotherPass123" },
        meta,
      ),
    ).rejects.toMatchObject({ code: "TOKEN_INVALID" });
    expect(getMemoryOutbox().some((m) => m.to === email && m.tag === "password-changed")).toBe(
      true,
    );
  });

  it("rejects expired reset tokens", async () => {
    const { email } = await createOwner({ label: "resetexp" });
    await requestPasswordReset({ email }, meta);
    const token = lastToken(email, "password-reset");
    await db.passwordResetToken.updateMany({
      where: { user: { email } },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    await expect(
      resetPassword({ token, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD }, meta),
    ).rejects.toMatchObject({ code: "TOKEN_INVALID" });
  });

  it("a newer reset request invalidates older links", async () => {
    const { email } = await createOwner({ label: "resetold" });
    await requestPasswordReset({ email }, meta);
    const first = lastToken(email, "password-reset");
    await requestPasswordReset({ email }, meta);
    await expect(
      resetPassword({ token: first, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD }, meta),
    ).rejects.toMatchObject({ code: "TOKEN_INVALID" });
  });

  it("responds identically for unknown emails and sends nothing", async () => {
    const email = uniqueEmail("ghost");
    const before = getMemoryOutbox().length;
    await expect(requestPasswordReset({ email }, meta)).resolves.toBeUndefined();
    expect(getMemoryOutbox().length).toBe(before);
  });

  it("rate-limits reset requests per email", async () => {
    const { email } = await createOwner({ label: "resetrl" });
    for (let i = 0; i < 3; i++) await requestPasswordReset({ email }, meta);
    await expect(requestPasswordReset({ email }, meta)).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
  });

  it("concurrent use of one reset token succeeds at most once", async () => {
    const { email } = await createOwner({ label: "race" });
    await requestPasswordReset({ email }, meta);
    const token = lastToken(email, "password-reset");
    const results = await Promise.allSettled([
      resetPassword({ token, password: "RacePassOne11", confirmPassword: "RacePassOne11" }, meta),
      resetPassword({ token, password: "RacePassTwo22", confirmPassword: "RacePassTwo22" }, meta),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("change password", () => {
  it("requires the current password and signs out other sessions only", async () => {
    const { email, token: current } = await createOwner({ label: "change" });
    const { token: other } = await login({ email, password: PASSWORD }, meta);
    const ctx = await contextForToken(current);

    await expect(
      changePassword(
        ctx.user,
        ctx.session.id,
        { currentPassword: "nope", password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
        meta,
      ),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });

    await changePassword(
      ctx.user,
      ctx.session.id,
      { currentPassword: PASSWORD, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD },
      meta,
    );
    expect(await validateSessionToken(current)).not.toBeNull();
    expect(await validateSessionToken(other)).toBeNull();
  });
});
