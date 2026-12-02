import { ForbiddenError } from "@/lib/errors";

/**
 * Authorization primitives. These are pure and framework-free so services can
 * enforce permissions regardless of the caller (server action, route handler,
 * worker, test). Checks are always against permission keys, never role names.
 */

export function hasPermission(ctx, permission) {
  return Boolean(ctx?.business && ctx.permissions?.has(permission));
}

export function assertPermission(ctx, permission) {
  if (!ctx?.business)
    throw new ForbiddenError("Select a business to continue.", "NO_ACTIVE_BUSINESS");
  if (!ctx.permissions?.has(permission)) throw new ForbiddenError();
}

/** Owners may manage anyone (incl. other owners); others only strictly lower ranks. */
export function canManageRank(ctx, targetRank) {
  if (!ctx?.role) return false;
  if (ctx.role.key === "OWNER") return true;
  return targetRank < ctx.role.rank;
}

export function assertCanManageRank(ctx, targetRank, message) {
  if (!canManageRank(ctx, targetRank)) {
    throw new ForbiddenError(
      message ?? "You can only manage members with a lower role than yours.",
      "ROLE_HIERARCHY",
    );
  }
}
