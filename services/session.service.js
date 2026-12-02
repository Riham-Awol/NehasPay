import "server-only";
import { db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { generateToken, hashToken } from "@/lib/security/tokens";

/**
 * Database-backed sessions. The cookie holds a random 256-bit token; only its
 * HMAC is stored. Sessions expire absolutely after SESSION_POLICY.absoluteMs
 * and after SESSION_POLICY.idleMs without activity, and are revoked on logout,
 * password change/reset and from the "Active sessions" page.
 */
export const SESSION_POLICY = Object.freeze({
  absoluteMs: 7 * 24 * 60 * 60 * 1000,
  idleMs: 12 * 60 * 60 * 1000,
  touchIntervalMs: 5 * 60 * 1000,
});

export const SAFE_USER_SELECT = Object.freeze({
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  status: true,
  image: true,
  createdAt: true,
});

export async function createSession(
  { userId, activeBusinessId = null, ipAddress, userAgent },
  client = db,
) {
  const token = generateToken();
  const now = Date.now();
  const session = await client.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      activeBusinessId,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
      expiresAt: new Date(now + SESSION_POLICY.absoluteMs),
    },
  });
  return { token, session };
}

/**
 * Resolves a session token. Returns `{ session, user }` or null. Expired,
 * idle, or otherwise invalid sessions are deleted.
 */
export async function validateSessionToken(token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: SAFE_USER_SELECT } },
  });
  if (!session) return null;

  const now = Date.now();
  const expired =
    session.expiresAt.getTime() <= now ||
    session.lastActiveAt.getTime() + SESSION_POLICY.idleMs <= now ||
    session.user.status !== "ACTIVE" ||
    !session.user.emailVerified;
  if (expired) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  if (now - session.lastActiveAt.getTime() > SESSION_POLICY.touchIntervalMs) {
    await db.session.updateMany({
      where: { id: session.id },
      data: { lastActiveAt: new Date(now) },
    });
  }

  const { user, ...rest } = session;
  return { session: rest, user };
}

export async function deleteSessionByToken(token) {
  if (typeof token !== "string" || !token) return;
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export function listSessions(userId) {
  return db.session.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { lastActiveAt: "desc" },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      lastActiveAt: true,
      expiresAt: true,
    },
  });
}

/** Revokes one of the user's own sessions (scoped by userId). */
export async function revokeSession(userId, sessionId) {
  const { count } = await db.session.deleteMany({ where: { id: sessionId, userId } });
  if (count === 0) throw new NotFoundError("Session not found.");
}

export async function revokeOtherSessions(userId, currentSessionId) {
  const { count } = await db.session.deleteMany({
    where: { userId, NOT: { id: currentSessionId } },
  });
  return count;
}

export async function revokeAllSessions(userId, client = db) {
  const { count } = await client.session.deleteMany({ where: { userId } });
  return count;
}
