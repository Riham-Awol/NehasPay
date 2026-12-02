/**
 * Role-based access control. Mirrors the MembershipRole enum in
 * prisma/schema.prisma. Checks are always evaluated server-side.
 */

export const ROLES = Object.freeze({
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  DEVELOPER: "DEVELOPER",
  ANALYST: "ANALYST",
  VIEWER: "VIEWER",
});

export const PERMISSIONS = Object.freeze({
  ORG_MANAGE: "org:manage",
  MEMBERS_MANAGE: "members:manage",
  BILLING_MANAGE: "billing:manage",
  API_KEYS_MANAGE: "api_keys:manage",
  VERIFICATIONS_CREATE: "verifications:create",
  VERIFICATIONS_READ: "verifications:read",
  AUDIT_READ: "audit:read",
});

const P = PERMISSIONS;

const ROLE_PERMISSIONS = {
  OWNER: Object.values(P),
  ADMIN: [
    P.MEMBERS_MANAGE,
    P.API_KEYS_MANAGE,
    P.VERIFICATIONS_CREATE,
    P.VERIFICATIONS_READ,
    P.AUDIT_READ,
  ],
  DEVELOPER: [P.API_KEYS_MANAGE, P.VERIFICATIONS_CREATE, P.VERIFICATIONS_READ],
  ANALYST: [P.VERIFICATIONS_CREATE, P.VERIFICATIONS_READ, P.AUDIT_READ],
  VIEWER: [P.VERIFICATIONS_READ],
};

export function hasPermission(role, permission) {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
