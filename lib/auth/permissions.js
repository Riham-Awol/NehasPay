/**
 * RBAC catalogue — single source of truth for permissions and system roles.
 * prisma/seed.mjs syncs this into the `permissions`, `roles` and
 * `role_permissions` tables; runtime checks read the database (so roles can
 * become customisable later) and always check PERMISSION KEYS, never role
 * names.
 *
 * Plain ESM with no imports so it can be used by the seed script, server code
 * and client components (for hiding UI — never for enforcement).
 */

export const PERMISSIONS = Object.freeze({
  BUSINESS_READ: "business:read",
  BUSINESS_UPDATE: "business:update",
  RECEIVING_ACCOUNTS_READ: "receiving_accounts:read",
  RECEIVING_ACCOUNTS_MANAGE: "receiving_accounts:manage",
  MEMBERS_READ: "members:read",
  MEMBERS_INVITE: "members:invite",
  MEMBERS_UPDATE_ROLE: "members:update_role",
  MEMBERS_REMOVE: "members:remove",
  ROLES_READ: "roles:read",
  BILLING_READ: "billing:read",
  BILLING_MANAGE: "billing:manage",
  API_KEYS_READ: "api_keys:read",
  API_KEYS_MANAGE: "api_keys:manage",
  VERIFICATIONS_READ: "verifications:read",
  VERIFICATIONS_CREATE: "verifications:create",
  VERIFICATIONS_REVIEW: "verifications:review",
  VERIFICATIONS_EXPORT: "verifications:export",
  RECEIPTS_UPLOAD: "receipts:upload",
  AUDIT_READ: "audit:read",
});

const P = PERMISSIONS;

/** @type {Array<{ key: string, name: string, description: string, group: string }>} */
export const PERMISSION_CATALOGUE = [
  {
    key: P.BUSINESS_READ,
    group: "Business",
    name: "View business",
    description: "View the business profile and settings.",
  },
  {
    key: P.BUSINESS_UPDATE,
    group: "Business",
    name: "Edit business",
    description: "Edit the business profile, contact details and settings.",
  },
  {
    key: P.RECEIVING_ACCOUNTS_READ,
    group: "Business",
    name: "View receiving accounts",
    description: "View accounts where the business receives payments.",
  },
  {
    key: P.RECEIVING_ACCOUNTS_MANAGE,
    group: "Business",
    name: "Manage receiving accounts",
    description: "Add, edit and remove receiving accounts.",
  },
  {
    key: P.MEMBERS_READ,
    group: "Team",
    name: "View team",
    description: "View team members and pending invitations.",
  },
  {
    key: P.MEMBERS_INVITE,
    group: "Team",
    name: "Invite members",
    description: "Invite people and revoke pending invitations.",
  },
  {
    key: P.MEMBERS_UPDATE_ROLE,
    group: "Team",
    name: "Change roles",
    description: "Change the role of lower-ranked members.",
  },
  {
    key: P.MEMBERS_REMOVE,
    group: "Team",
    name: "Remove members",
    description: "Remove lower-ranked members from the business.",
  },
  {
    key: P.ROLES_READ,
    group: "Team",
    name: "View roles",
    description: "View roles and their permissions.",
  },
  {
    key: P.BILLING_READ,
    group: "Billing",
    name: "View billing",
    description: "View plan, usage and invoices.",
  },
  {
    key: P.BILLING_MANAGE,
    group: "Billing",
    name: "Manage billing",
    description: "Change plan and payment methods.",
  },
  {
    key: P.API_KEYS_READ,
    group: "Developers",
    name: "View API keys",
    description: "View API key metadata (never secrets).",
  },
  {
    key: P.API_KEYS_MANAGE,
    group: "Developers",
    name: "Manage API keys",
    description: "Create, rotate and revoke API keys.",
  },
  {
    key: P.VERIFICATIONS_READ,
    group: "Verification",
    name: "View verifications",
    description: "View verification results and history.",
  },
  {
    key: P.VERIFICATIONS_CREATE,
    group: "Verification",
    name: "Verify payments",
    description: "Submit payments for verification.",
  },
  {
    key: P.VERIFICATIONS_REVIEW,
    group: "Verification",
    name: "Review verifications",
    description:
      "Add notes, flag, reject and re-check transactions. Cannot mark payments verified.",
  },
  {
    key: P.VERIFICATIONS_EXPORT,
    group: "Verification",
    name: "Export verifications",
    description: "Download transaction history as CSV or PDF.",
  },
  {
    key: P.RECEIPTS_UPLOAD,
    group: "Verification",
    name: "Upload receipts",
    description: "Upload receipts for extraction and verification.",
  },
  {
    key: P.AUDIT_READ,
    group: "Security",
    name: "View audit log",
    description: "View the business audit trail.",
  },
];

export const ROLE_KEYS = Object.freeze({
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  FINANCE_MANAGER: "FINANCE_MANAGER",
  DEVELOPER: "DEVELOPER",
  VERIFIER: "VERIFIER",
  VIEWER: "VIEWER",
});

const ALL = PERMISSION_CATALOGUE.map((p) => p.key);

/**
 * System roles. `rank` drives escalation rules: a member can only invite,
 * re-assign or remove members whose role ranks strictly below their own
 * (owners may additionally manage other owners).
 */
export const SYSTEM_ROLES = [
  {
    key: ROLE_KEYS.OWNER,
    name: "Business Owner",
    rank: 100,
    description: "Full control of the business, including billing and ownership.",
    permissions: ALL,
  },
  {
    key: ROLE_KEYS.ADMIN,
    name: "Business Admin",
    rank: 80,
    description: "Manages the business profile, team and integrations. Cannot manage billing.",
    permissions: ALL.filter((k) => k !== P.BILLING_MANAGE),
  },
  {
    key: ROLE_KEYS.FINANCE_MANAGER,
    name: "Finance Manager",
    rank: 60,
    description: "Owns billing, receiving accounts and reconciliation.",
    permissions: [
      P.BUSINESS_READ,
      P.RECEIVING_ACCOUNTS_READ,
      P.RECEIVING_ACCOUNTS_MANAGE,
      P.MEMBERS_READ,
      P.ROLES_READ,
      P.BILLING_READ,
      P.BILLING_MANAGE,
      P.VERIFICATIONS_READ,
      P.VERIFICATIONS_CREATE,
      P.VERIFICATIONS_REVIEW,
      P.VERIFICATIONS_EXPORT,
      P.RECEIPTS_UPLOAD,
      P.AUDIT_READ,
    ],
  },
  {
    key: ROLE_KEYS.DEVELOPER,
    name: "Developer",
    rank: 50,
    description: "Integrates PaySure via the API and manages API keys.",
    permissions: [
      P.BUSINESS_READ,
      P.MEMBERS_READ,
      P.ROLES_READ,
      P.API_KEYS_READ,
      P.API_KEYS_MANAGE,
      P.VERIFICATIONS_READ,
      P.VERIFICATIONS_CREATE,
    ],
  },
  {
    key: ROLE_KEYS.VERIFIER,
    name: "Verifier",
    rank: 40,
    description: "Verifies payments and uploads receipts day to day.",
    permissions: [P.BUSINESS_READ, P.VERIFICATIONS_READ, P.VERIFICATIONS_CREATE, P.RECEIPTS_UPLOAD],
  },
  {
    key: ROLE_KEYS.VIEWER,
    name: "Viewer",
    rank: 10,
    description: "Read-only access to business information and verification results.",
    permissions: [P.BUSINESS_READ, P.MEMBERS_READ, P.VERIFICATIONS_READ],
  },
];

/** Client-side helper for showing/hiding UI. Enforcement happens on the server. */
export function can(permissions, permission) {
  if (!permissions) return false;
  return Array.isArray(permissions)
    ? permissions.includes(permission)
    : permissions.has?.(permission) === true;
}
