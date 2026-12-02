# PaySure — Project status

_Last updated: 2026-12-02 · Current phase: **2 — Authentication & multi-tenant business management (complete)**_

## Phase 2 deliverables

| Requirement                                                                                                         | Status | Where                                                                                               |
| ------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| User registration                                                                                                   | ✅     | `/register`, `services/auth.service.js`                                                             |
| Email verification                                                                                                  | ✅     | 24 h single-use hashed tokens, `/verify-email`, resend                                              |
| Login and logout                                                                                                    | ✅     | `/login`, user menu → Sign out (server session deleted)                                             |
| Password reset                                                                                                      | ✅     | `/forgot-password`, `/reset-password`; revokes all sessions                                         |
| Session management                                                                                                  | ✅     | DB sessions, 7 d absolute / 12 h idle; `/dashboard/account` lists and revokes devices               |
| Secure password hashing                                                                                             | ✅     | Argon2id (OWASP parameters)                                                                         |
| Login protection & rate limiting                                                                                    | ✅     | Per-IP / per-email limits (Redis or in-memory), 5-strike lockout, generic errors                    |
| 8-step business onboarding                                                                                          | ✅     | Account → name → type → country → currency → contact → receiving account (optional) → plan          |
| Users in multiple businesses                                                                                        | ✅     | Memberships; invitations; `/onboarding` to add more businesses                                      |
| Independent data per business, `business_id` scoping                                                                | ✅     | `lib/db/tenant.js` tenant-scoped client; context from session only                                  |
| Switching businesses                                                                                                | ✅     | Sidebar switcher; membership verified server-side                                                   |
| Cross-tenant access prevention                                                                                      | ✅     | Verified — see `PHASE_2_TEST_REPORT.md`                                                             |
| Roles: Owner, Admin, Developer, Finance Manager, Verifier, Viewer                                                   | ✅     | `roles` table, seeded                                                                               |
| Granular permissions (not role names)                                                                               | ✅     | 17 permission keys; checks use keys only                                                            |
| Business profile                                                                                                    | ✅     | `/dashboard/business` (+ receiving accounts)                                                        |
| Team members, invite, manage roles                                                                                  | ✅     | `/dashboard/team`, `/dashboard/team/roles`                                                          |
| Organization settings                                                                                               | ✅     | `/dashboard/settings` (region, leave business)                                                      |
| RBAC middleware                                                                                                     | ✅     | `middleware.js` (optimistic), `lib/auth/rbac.js` (`runAction`, `withApiPermission`), service guards |
| Prisma schema: users, businesses, memberships, roles, permissions, invitations, sessions, email verification tokens | ✅     | + `role_permissions`, `password_reset_tokens`, `receiving_accounts`, `audit_logs`                   |
| Security tests: unauthorized access, tenant isolation, session expiry, password reset, privilege escalation         | ✅     | 64 integration + 35 E2E checks                                                                      |
| `PHASE_2_TEST_REPORT.md`                                                                                            | ✅     |                                                                                                     |

Also delivered: audit-log viewer (`/dashboard/audit-log`) with a DB trigger that keeps entries
immutable, session-authenticated APIs (`/api/business`, `/api/team`), email transports
(console / file / memory / SMTP), `docs/SECURITY.md`.

## Decisions to review

- **Custom database sessions instead of Auth.js.** Phase 1 prepared for Auth.js, but its
  credentials provider only supports stateless JWT sessions, which can't meet the session
  listing and revocation requirements (revoke on password reset, "sign out other devices",
  idle timeout). OAuth sign-in can be added later on top of the same session table.
- **Organizations renamed to Businesses** (`businesses`, `business_id`) to match the Phase 2
  specification. The migration was applied with `migrate deploy` to an empty dev database.
- **Plans** are recorded on the business but not billed; prices are still unpublished.
- **Receiving account numbers** are stored in plain text (they're shared with payers) and
  masked in the UI. Revisit if regulations require encryption at rest.

## Known issues / follow-ups

- Dependency advisories that need major upgrades: Zod 4, Prisma 7, Next.js 16 (see the test
  report for exposure analysis). `nodemailer` was upgraded in this phase.
- Next.js 15.5: `loading.jsx` boundaries around pages with `revalidatePath` server actions
  can hang the action; the dashboard skeleton is scoped to the overview
  (`docs/DEVELOPMENT.md` → Known issues).
- Business `status` stays `PENDING_VERIFICATION`; KYB review isn't built yet.
- No admin back-office yet (suspending users or businesses requires direct DB access).
- Rate limits fall back to per-instance memory without `REDIS_URL`; configure Redis for
  multi-instance deployments.
- No account deletion, email change or MFA yet.

## Roadmap

| Phase | Scope                                                                                                                                  |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------- |
| ~~1~~ | ~~Foundation~~ ✅                                                                                                                      |
| ~~2~~ | ~~Authentication, onboarding, multi-tenancy, RBAC, team management~~ ✅                                                                |
| 3     | Payment provider integration framework (adapter interface, credential vault), transaction ID verification, verification history        |
| 4     | Receipt uploads (object storage), OCR pipeline on BullMQ workers, review queue                                                         |
| 5     | Public REST API: hashed API keys, rate limiting, idempotency, signed webhooks, docs, sandbox                                           |
| 6     | Usage metering, billing and invoicing, analytics, notifications                                                                        |
| 7     | Hardening: MFA, KYB review and admin console, observability, CI/CD, backups, external pentest, Amharic (i18n), international expansion |
