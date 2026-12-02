import "server-only";
import { db } from "@/lib/db";
import { tenantDb } from "@/lib/db/tenant";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { assertPermission } from "@/lib/auth/guard";

/**
 * Appends an audit entry. Pass a transaction client as `client` to make the
 * entry atomic with the change it records. Never throws into the caller's
 * happy path for non-transactional writes.
 */
export async function recordAudit(entry, client = db) {
  const data = {
    businessId: entry.businessId ?? null,
    actorUserId: entry.actorUserId ?? null,
    action: entry.action,
    entityType: entry.entityType ?? null,
    entityId: entry.entityId ?? null,
    metadata: entry.metadata ?? undefined,
    ipAddress: entry.meta?.ipAddress ?? null,
    userAgent: entry.meta?.userAgent ?? null,
  };
  if (client !== db) return client.auditLog.create({ data });
  try {
    return await db.auditLog.create({ data });
  } catch (error) {
    console.error("[audit] failed to record", entry.action, error.message);
    return null;
  }
}

export async function listAuditLogs(ctx, { take = 100 } = {}) {
  assertPermission(ctx, PERMISSIONS.AUDIT_READ);
  return tenantDb(ctx.business.id).auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(take, 500),
    include: { actor: { select: { id: true, name: true, email: true } } },
  });
}
