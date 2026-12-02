import "server-only";
import { db } from "@/lib/db";
import { NotFoundError } from "@/lib/errors";
import { recordAudit } from "./audit.service";

const INACTIVE_STATUSES = new Set(["SUSPENDED", "CLOSED"]);

/**
 * Builds the request's tenant context from a validated session. This is the
 * ONLY place `ctx.business` and `ctx.permissions` come from: the active
 * business is re-checked against the user's memberships on every request, so
 * a removed member, a forged activeBusinessId or a suspended business never
 * yields access.
 *
 * @returns {Promise<import("@/types").TenantContext>}
 */
export async function resolveTenantContext({ session, user }) {
  const memberships = await db.membership.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    include: {
      business: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          plan: true,
          country: true,
          currency: true,
        },
      },
      role: {
        select: {
          id: true,
          key: true,
          name: true,
          rank: true,
          permissions: { select: { permission: { select: { key: true } } } },
        },
      },
    },
  });

  const usable = memberships.filter((m) => !INACTIVE_STATUSES.has(m.business.status));
  const active = usable.find((m) => m.businessId === session.activeBusinessId) ?? usable[0] ?? null;

  if ((active?.businessId ?? null) !== session.activeBusinessId) {
    await db.session.updateMany({
      where: { id: session.id },
      data: { activeBusinessId: active?.businessId ?? null },
    });
  }

  return {
    user,
    session: { ...session, activeBusinessId: active?.businessId ?? null },
    businesses: usable.map((m) => ({
      id: m.business.id,
      name: m.business.name,
      roleName: m.role.name,
    })),
    business: active?.business ?? null,
    membership: active ? { id: active.id, createdAt: active.createdAt } : null,
    role: active
      ? { id: active.role.id, key: active.role.key, name: active.role.name, rank: active.role.rank }
      : null,
    permissions: new Set(active ? active.role.permissions.map((rp) => rp.permission.key) : []),
  };
}

/** Switches the session's active business after verifying membership. */
export async function switchActiveBusiness({ session, user }, businessId, meta) {
  const membership =
    typeof businessId === "string" && businessId
      ? await db.membership.findUnique({
          where: { businessId_userId: { businessId, userId: user.id } },
          include: { business: { select: { status: true } } },
        })
      : null;
  // Same error whether the business doesn't exist or the user isn't a member.
  if (!membership || INACTIVE_STATUSES.has(membership.business.status)) {
    await recordAudit({
      actorUserId: user.id,
      action: "business.switch_denied",
      entityType: "Business",
      entityId: typeof businessId === "string" ? businessId.slice(0, 64) : null,
      meta,
    });
    throw new NotFoundError("Business not found.");
  }
  await db.session.update({ where: { id: session.id }, data: { activeBusinessId: businessId } });
}
