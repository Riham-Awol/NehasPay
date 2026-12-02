import "server-only";
import { db } from "@/lib/db";
import { tenantDb } from "@/lib/db/tenant";
import { assertCanManageRank, assertPermission } from "@/lib/auth/guard";
import { PERMISSIONS, ROLE_KEYS } from "@/lib/auth/permissions";
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  parseOrThrow,
} from "@/lib/errors";
import { sendMail } from "@/lib/mail";
import { invitationEmail } from "@/lib/mail/templates";
import { hashPassword } from "@/lib/security/password";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { generateToken, hashToken } from "@/lib/security/tokens";
import { invitedAccountSchema } from "@/lib/validation/auth";
import { changeRoleSchema, idSchema, inviteMemberSchema } from "@/lib/validation/team";
import { recordAudit } from "./audit.service";
import { createSession } from "./session.service";

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_INVALID = "This invitation is invalid, has expired or has already been used.";

/**
 * Privilege-escalation rules (enforced here, not in the UI):
 *  1. Every operation requires a specific permission key.
 *  2. You can only invite / assign roles ranked strictly below your own
 *     (Business Owners may also grant Owner).
 *  3. You can only change or remove members ranked strictly below you
 *     (Owners may manage other Owners).
 *  4. You can never change your own role.
 *  5. A business always keeps at least one Owner.
 */

export function listRoles() {
  return db.role.findMany({
    orderBy: { rank: "desc" },
    include: { permissions: { include: { permission: true } } },
  });
}

async function getRoleByKey(key) {
  const role = await db.role.findUnique({ where: { key } });
  if (!role) throw new ValidationError({ roleKey: ["Select a valid role"] });
  return role;
}

async function ownerCount(scoped) {
  return scoped.membership.count({ where: { role: { key: ROLE_KEYS.OWNER } } });
}

// ── Members ────────────────────────────────────────────────────────────────

export async function listMembers(ctx) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_READ);
  return tenantDb(ctx.business.id).membership.findMany({
    orderBy: [{ role: { rank: "desc" } }, { createdAt: "asc" }],
    include: {
      user: { select: { id: true, name: true, email: true, lastLoginAt: true } },
      role: { select: { id: true, key: true, name: true, rank: true } },
    },
  });
}

export async function changeMemberRole(ctx, input, meta) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_UPDATE_ROLE);
  const { membershipId, roleKey } = parseOrThrow(changeRoleSchema, input);
  const scoped = tenantDb(ctx.business.id);

  const target = await scoped.membership.findUnique({
    where: { id: membershipId },
    include: { role: true },
  });
  if (!target) throw new NotFoundError("Member not found.");
  if (target.userId === ctx.user.id)
    throw new ForbiddenError("You can't change your own role.", "SELF_ROLE_CHANGE");

  const newRole = await getRoleByKey(roleKey);
  assertCanManageRank(ctx, target.role.rank);
  assertCanManageRank(ctx, newRole.rank, "You can only assign roles below your own.");
  if (target.roleId === newRole.id) return target;

  if (target.role.key === ROLE_KEYS.OWNER && newRole.key !== ROLE_KEYS.OWNER) {
    if ((await ownerCount(scoped)) <= 1) {
      throw new ForbiddenError("A business must keep at least one owner.", "LAST_OWNER");
    }
  }

  const updated = await scoped.membership.update({
    where: { id: membershipId },
    data: { roleId: newRole.id },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "member.role_changed",
    entityType: "Membership",
    entityId: membershipId,
    metadata: { userId: target.userId, from: target.role.key, to: newRole.key },
    meta,
  });
  return updated;
}

export async function removeMember(ctx, membershipId, meta) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_REMOVE);
  const id = parseOrThrow(idSchema, membershipId);
  const scoped = tenantDb(ctx.business.id);
  const target = await scoped.membership.findUnique({ where: { id }, include: { role: true } });
  if (!target) throw new NotFoundError("Member not found.");
  if (target.userId === ctx.user.id) {
    throw new ForbiddenError("Use “Leave business” to remove yourself.", "SELF_REMOVE");
  }
  assertCanManageRank(ctx, target.role.rank);
  if (target.role.key === ROLE_KEYS.OWNER && (await ownerCount(scoped)) <= 1) {
    throw new ForbiddenError("A business must keep at least one owner.", "LAST_OWNER");
  }

  await scoped.membership.delete({ where: { id } });
  // Any session of that user acting on this business loses it immediately.
  await db.session.updateMany({
    where: { userId: target.userId, activeBusinessId: ctx.business.id },
    data: { activeBusinessId: null },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "member.removed",
    entityType: "Membership",
    entityId: id,
    metadata: { userId: target.userId, role: target.role.key },
    meta,
  });
}

export async function leaveBusiness(ctx, meta) {
  if (!ctx?.business || !ctx.membership) throw new ForbiddenError("Select a business to continue.");
  const scoped = tenantDb(ctx.business.id);
  if (ctx.role.key === ROLE_KEYS.OWNER && (await ownerCount(scoped)) <= 1) {
    throw new ForbiddenError(
      "You're the only owner. Make another member an owner before leaving.",
      "LAST_OWNER",
    );
  }
  await scoped.membership.delete({ where: { id: ctx.membership.id } });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "member.left",
    entityType: "Membership",
    entityId: ctx.membership.id,
    meta,
  });
}

// ── Invitations (business side) ────────────────────────────────────────────

export async function listInvitations(ctx) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_READ);
  const invitations = await tenantDb(ctx.business.id).invitation.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      role: { select: { key: true, name: true, rank: true } },
      invitedBy: { select: { name: true } },
    },
  });
  const now = new Date();
  return invitations.map((i) => ({ ...i, expired: i.expiresAt <= now }));
}

export async function inviteMember(ctx, input, meta) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_INVITE);
  const { email, roleKey } = parseOrThrow(inviteMemberSchema, input);
  const role = await getRoleByKey(roleKey);
  assertCanManageRank(ctx, role.rank, "You can only invite people to roles below your own.");
  await enforceRateLimits([
    { key: `invite:business:${ctx.business.id}`, ...LIMITS.invitesPerBusiness },
  ]);

  const scoped = tenantDb(ctx.business.id);
  const existingMember = await scoped.membership.findFirst({ where: { user: { email } } });
  if (existingMember) {
    throw new ValidationError({ email: ["This person is already a member of this business."] });
  }

  const token = generateToken();
  const invitation = await db.$transaction(async (tx) => {
    // Supersede any earlier pending invitation for the same email.
    await tx.invitation.updateMany({
      where: { businessId: ctx.business.id, email, status: "PENDING" },
      data: { status: "REVOKED" },
    });
    return tx.invitation.create({
      data: {
        businessId: ctx.business.id,
        email,
        roleId: role.id,
        tokenHash: hashToken(token),
        invitedById: ctx.user.id,
        expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      },
      select: { id: true, email: true, expiresAt: true },
    });
  });

  await sendMail({
    to: email,
    ...invitationEmail({
      businessName: ctx.business.name,
      inviterName: ctx.user.name,
      roleName: role.name,
      token,
    }),
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "invitation.created",
    entityType: "Invitation",
    entityId: invitation.id,
    metadata: { email, role: role.key },
    meta,
  });
  return invitation;
}

async function getPendingInvitationForManage(ctx, invitationId) {
  const id = parseOrThrow(idSchema, invitationId);
  const invitation = await tenantDb(ctx.business.id).invitation.findFirst({
    where: { id, status: "PENDING" },
    include: { role: true },
  });
  if (!invitation) throw new NotFoundError("Invitation not found.");
  assertCanManageRank(ctx, invitation.role.rank);
  return invitation;
}

export async function revokeInvitation(ctx, invitationId, meta) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_INVITE);
  const invitation = await getPendingInvitationForManage(ctx, invitationId);
  await tenantDb(ctx.business.id).invitation.updateMany({
    where: { id: invitation.id, status: "PENDING" },
    data: { status: "REVOKED" },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "invitation.revoked",
    entityType: "Invitation",
    entityId: invitation.id,
    metadata: { email: invitation.email },
    meta,
  });
}

export async function resendInvitation(ctx, invitationId, meta) {
  assertPermission(ctx, PERMISSIONS.MEMBERS_INVITE);
  const invitation = await getPendingInvitationForManage(ctx, invitationId);
  const token = generateToken();
  await tenantDb(ctx.business.id).invitation.update({
    where: { id: invitation.id },
    data: { tokenHash: hashToken(token), expiresAt: new Date(Date.now() + INVITATION_TTL_MS) },
  });
  await sendMail({
    to: invitation.email,
    ...invitationEmail({
      businessName: ctx.business.name,
      inviterName: ctx.user.name,
      roleName: invitation.role.name,
      token,
    }),
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "invitation.resent",
    entityType: "Invitation",
    entityId: invitation.id,
    meta,
  });
}

// ── Invitations (invitee side) ─────────────────────────────────────────────

async function findValidInvitation(client, token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
  const invitation = await client.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      business: { select: { id: true, name: true, status: true } },
      role: { select: { id: true, key: true, name: true } },
      invitedBy: { select: { name: true } },
    },
  });
  if (
    !invitation ||
    invitation.status !== "PENDING" ||
    invitation.expiresAt <= new Date() ||
    ["SUSPENDED", "CLOSED"].includes(invitation.business.status)
  ) {
    return null;
  }
  return invitation;
}

/** Public preview for the /invite/[token] page. */
export async function getInvitationPreview(token) {
  const invitation = await findValidInvitation(db, token);
  if (!invitation) return null;
  const accountExists = Boolean(
    await db.user.findUnique({ where: { email: invitation.email }, select: { id: true } }),
  );
  return {
    email: invitation.email,
    businessName: invitation.business.name,
    roleName: invitation.role.name,
    inviterName: invitation.invitedBy?.name ?? null,
    expiresAt: invitation.expiresAt,
    accountExists,
  };
}

async function claimInvitation(tx, invitation, userId, meta) {
  const claimed = await tx.invitation.updateMany({
    where: { id: invitation.id, status: "PENDING" },
    data: { status: "ACCEPTED", acceptedById: userId, acceptedAt: new Date() },
  });
  if (claimed.count !== 1) throw new AppError(INVITE_INVALID, { code: "INVITATION_INVALID" });
  await tx.membership.upsert({
    where: { businessId_userId: { businessId: invitation.businessId, userId } },
    update: {},
    create: { businessId: invitation.businessId, userId, roleId: invitation.roleId },
  });
  await recordAudit(
    {
      businessId: invitation.businessId,
      actorUserId: userId,
      action: "invitation.accepted",
      entityType: "Invitation",
      entityId: invitation.id,
      metadata: { role: invitation.role.key },
      meta,
    },
    tx,
  );
}

/** A signed-in user accepts an invitation sent to their own email address. */
export async function acceptInvitation({ session, user }, token, meta) {
  const invitation = await findValidInvitation(db, token);
  if (!invitation) throw new AppError(INVITE_INVALID, { code: "INVITATION_INVALID" });
  if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    await recordAudit({
      businessId: invitation.businessId,
      actorUserId: user.id,
      action: "invitation.email_mismatch",
      entityType: "Invitation",
      entityId: invitation.id,
      meta,
    });
    throw new ForbiddenError(
      "This invitation was sent to a different email address. Sign in with that account to accept it.",
      "INVITATION_EMAIL_MISMATCH",
    );
  }
  await db.$transaction(async (tx) => {
    await claimInvitation(tx, invitation, user.id, meta);
    await tx.session.update({
      where: { id: session.id },
      data: { activeBusinessId: invitation.businessId },
    });
  });
  return { businessId: invitation.businessId, businessName: invitation.business.name };
}

/**
 * New user registers from an invitation link. The link was delivered to the
 * invited inbox, so the email is treated as verified. Returns a session.
 */
export async function registerFromInvitation(token, input, meta) {
  await enforceRateLimits([{ key: `register:ip:${meta.ipAddress}`, ...LIMITS.registerPerIp }]);
  const data = parseOrThrow(invitedAccountSchema, input);
  const invitation = await findValidInvitation(db, token);
  if (!invitation) throw new AppError(INVITE_INVALID, { code: "INVITATION_INVALID" });
  if (await db.user.findUnique({ where: { email: invitation.email }, select: { id: true } })) {
    throw new AppError(
      "An account with this email already exists. Sign in to accept the invitation.",
      {
        code: "ACCOUNT_EXISTS",
      },
    );
  }
  const passwordHash = await hashPassword(data.password);
  return db.$transaction(async (tx) => {
    const now = new Date();
    const user = await tx.user.create({
      data: {
        name: data.name,
        email: invitation.email,
        passwordHash,
        passwordChangedAt: now,
        emailVerified: now,
        lastLoginAt: now,
      },
    });
    await recordAudit(
      {
        actorUserId: user.id,
        action: "auth.registered",
        entityType: "User",
        entityId: user.id,
        metadata: { via: "invitation" },
        meta,
      },
      tx,
    );
    await claimInvitation(tx, invitation, user.id, meta);
    return createSession({ userId: user.id, activeBusinessId: invitation.businessId, ...meta }, tx);
  });
}
