import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/security/tokens";
import { login } from "@/services/auth.service";
import {
  SESSION_POLICY,
  deleteSessionByToken,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  validateSessionToken,
} from "@/services/session.service";
import { PASSWORD, createOwner, meta } from "../helpers";

describe("session management", () => {
  it("stores only an HMAC of the session token", async () => {
    const { token } = await createOwner({ label: "sess" });
    const row = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    expect(row).not.toBeNull();
    expect(await db.session.count({ where: { tokenHash: token } })).toBe(0);
  });

  it("rejects missing, malformed and forged tokens", async () => {
    expect(await validateSessionToken(undefined)).toBeNull();
    expect(await validateSessionToken("")).toBeNull();
    expect(await validateSessionToken("x".repeat(500))).toBeNull();
    expect(await validateSessionToken("forged-session-token-forged-session")).toBeNull();
  });

  it("expires sessions after the absolute lifetime and deletes them", async () => {
    const { token } = await createOwner({ label: "abs" });
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await validateSessionToken(token)).toBeNull();
    expect(await db.session.count({ where: { tokenHash: hashToken(token) } })).toBe(0);
  });

  it("expires idle sessions", async () => {
    const { token } = await createOwner({ label: "idle" });
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastActiveAt: new Date(Date.now() - SESSION_POLICY.idleMs - 1000) },
    });
    expect(await validateSessionToken(token)).toBeNull();
  });

  it("refreshes lastActiveAt on use (sliding idle window)", async () => {
    const { token } = await createOwner({ label: "touch" });
    const stale = new Date(Date.now() - SESSION_POLICY.touchIntervalMs - 60_000);
    await db.session.update({
      where: { tokenHash: hashToken(token) },
      data: { lastActiveAt: stale },
    });
    await validateSessionToken(token);
    const row = await db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    expect(row.lastActiveAt.getTime()).toBeGreaterThan(stale.getTime());
  });

  it("invalidates sessions of suspended users", async () => {
    const { token, email } = await createOwner({ label: "susp" });
    await db.user.update({ where: { email }, data: { status: "SUSPENDED" } });
    expect(await validateSessionToken(token)).toBeNull();
  });

  it("logout deletes the session", async () => {
    const { token } = await createOwner({ label: "logout" });
    await deleteSessionByToken(token);
    expect(await validateSessionToken(token)).toBeNull();
  });

  it("lists and revokes sessions, scoped to their owner", async () => {
    const a = await createOwner({ label: "sa" });
    const b = await createOwner({ label: "sb" });
    const { token: a2 } = await login({ email: a.email, password: PASSWORD }, meta);

    const sessions = await listSessions(a.ctx.user.id);
    expect(sessions).toHaveLength(2);
    expect(sessions.every((s) => !("tokenHash" in s))).toBe(true);

    // B cannot revoke A's session by id.
    const target = sessions.find((s) => s.id !== a.ctx.session.id);
    await expect(revokeSession(b.ctx.user.id, target.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await validateSessionToken(a2)).not.toBeNull();

    await revokeSession(a.ctx.user.id, target.id);
    expect(await validateSessionToken(a2)).toBeNull();

    const { token: a3 } = await login({ email: a.email, password: PASSWORD }, meta);
    expect(await revokeOtherSessions(a.ctx.user.id, a.ctx.session.id)).toBe(1);
    expect(await validateSessionToken(a3)).toBeNull();
    expect(await validateSessionToken(a.token)).not.toBeNull();
  });
});
