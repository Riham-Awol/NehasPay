# Security model

This document describes how PaySure authenticates users, isolates tenants and
authorises actions. It is the reference for reviewing any change that touches
`lib/auth`, `lib/db/tenant.js`, `lib/security` or `services/`.

## Authentication

| Concern                | Implementation                                                                                                                                                                                                                                                                                      |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Password hashing       | Argon2id (`@node-rs/argon2`), 19 MiB memory, t=2, p=1 (OWASP baseline). PHC strings embed parameters so they can be raised later.                                                                                                                                                                   |
| Password policy        | 10–128 chars, upper + lower case + digit. Enforced by Zod on client and server.                                                                                                                                                                                                                     |
| Sessions               | Database-backed. Cookie holds a random 256-bit token; DB stores `HMAC-SHA256(AUTH_SECRET, token)`. A DB leak cannot be replayed as cookies.                                                                                                                                                         |
| Cookie                 | `__Host-paysure_session` in production: `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, host-only.                                                                                                                                                                                                  |
| Expiry                 | 7-day absolute lifetime, 12-hour idle timeout (sliding, touched at most every 5 min). Expired rows are deleted on use.                                                                                                                                                                              |
| Revocation             | Logout deletes the row. Password reset revokes **all** sessions; password change revokes all **other** sessions. Users can revoke individual sessions or all others from _Account & security_. Suspended users and unverified emails invalidate sessions immediately.                               |
| Email verification     | Required before first sign-in. 24-hour single-use token (hashed at rest). Resending invalidates earlier links.                                                                                                                                                                                      |
| Password reset         | 1-hour single-use token (hashed), claimed atomically (`UPDATE … WHERE used_at IS NULL`) so concurrent submissions can't both succeed. Newer requests invalidate older links. A "password changed" notification is emailed.                                                                          |
| Enumeration resistance | Registration, password reset and verification resend respond identically whether or not the email exists. Login returns the same message for unknown email and wrong password, and verifies against a dummy hash so timing is similar. Unverified status is revealed only after a correct password. |
| CSRF                   | Mutations are Next.js Server Actions (POST, Origin-checked by Next.js) plus `SameSite=Lax` cookies. GET requests never mutate state except email verification, which is idempotent and harmless to pre-fetch.                                                                                       |
| Open redirects         | `?next=` is restricted to same-origin relative paths (`safeRedirectPath`).                                                                                                                                                                                                                          |

### Login protection

- **Rate limits** (fixed window; Redis when `REDIS_URL` is set, in-memory otherwise):
  login 30 / 15 min per IP and 10 / 15 min per email; registration 10 / hour per IP;
  password reset 10 / hour per IP and 3 / 15 min per email; verification resend
  3 / 15 min per email; invitations 50 / day per business; password change 5 / 15 min per user.
- **Account lockout**: 5 consecutive failed passwords lock the account for 15 minutes.
  While locked, even the correct password is refused. Success resets the counter.
- Client IP comes from `X-Forwarded-For` **only** when `TRUST_PROXY=true`, so clients
  cannot spoof their IP to evade per-IP limits.

## Multi-tenancy

- `Business` is the tenant. Business-owned tables (`memberships`, `invitations`,
  `receiving_accounts`, `audit_logs`) carry an indexed `business_id`.
- **The active business is never taken from input.** It is stored on the session row and
  re-validated against `memberships` on every request (`resolveTenantContext`). A forged
  `active_business_id`, a removed membership or a suspended business yields no access and
  the session self-heals.
- **Tenant-scoped client** (`lib/db/tenant.js`): services access business-owned tables only
  through `tenantDb(ctx.business.id)`, a Prisma extension that injects `business_id` into
  every read/update/delete and every create, and throws `TenantViolationError` on any
  attempt to target or move a row to another business. A test asserts that every model
  with a `businessId` column is registered, so new models can't silently bypass it.
- Cross-tenant lookups return **404**, indistinguishable from a non-existent id.
- Switching business verifies membership server-side; denied attempts are audited.

## Authorisation (RBAC)

- Permissions are fine-grained keys (`members:invite`, `business:update`, …). Roles are
  bundles of permissions stored in `roles` / `permissions` / `role_permissions`, seeded from
  `lib/auth/permissions.js`. **Code checks permission keys, never role names.**
- Enforcement layers:
  1. `middleware.js` — optimistic redirect when no session cookie (UX only).
  2. `requireTenantContext()` in every dashboard layout/page — validates the session in the DB.
  3. `runAction(permission, fn)` / `withApiPermission(permission, handler)` (`lib/auth/rbac.js`)
     — reject 401/403 before business logic runs.
  4. Services call `assertPermission(ctx, …)` themselves (defence in depth).
- UI hides controls the member can't use, but the UI is never the enforcement point.

### Privilege-escalation rules (enforced in `services/team.service.js`)

1. You can only invite to, or assign, roles ranked **strictly below** your own.
   Business Owners may additionally grant Owner.
2. You can only change or remove members ranked strictly below you (Owners may manage Owners).
3. You can never change your own role or remove yourself via member management.
4. A business always keeps at least one Owner (demote / remove / leave are blocked).
5. Invitations can only be accepted by the invited email address; they are single-use,
   expire after 7 days, and re-inviting supersedes the earlier link.
6. Role changes and removals apply on the member's very next request (context is rebuilt
   from the database each time).

| Role            | Rank | Notable permissions                                   |
| --------------- | ---- | ----------------------------------------------------- |
| Business Owner  | 100  | Everything, including billing and granting Owner      |
| Business Admin  | 80   | Everything except `billing:manage`                    |
| Finance Manager | 60   | Billing, receiving accounts, audit log, verifications |
| Developer       | 50   | API keys, verifications                               |
| Verifier        | 40   | Verify payments, upload receipts                      |
| Viewer          | 10   | Read business, team and verification results          |

## Audit trail

`audit_logs` records registrations, verifications, logins (success, failure, lockout),
logouts, password reset/change, session revocation, business creation/updates, receiving
account changes, invitations, role changes, removals and denied business switches, with IP
and user agent. A database trigger rejects any UPDATE that changes audit content (only the
`ON DELETE SET NULL` foreign-key cascade is allowed).

## Secrets

- `AUTH_SECRET` (≥ 32 chars) keys all token HMACs. Rotating it signs everyone out and
  invalidates outstanding email/reset/invite links.
- `lib/env` is `server-only`; only `NEXT_PUBLIC_*` values reach the browser.
- Passwords are never logged, echoed back to forms, or included in audit metadata.

## Payment verification integrity

See [VERIFICATION.md](./VERIFICATION.md). In summary, enforced by PostgreSQL triggers in
addition to application code:

- `verification_attempts` and `transaction_review_actions` are immutable / append-only.
- `payment_transactions.status = 'VERIFIED'` requires `verified_attempt_id` to reference a
  `VERIFIED` attempt of the same transaction; a verified transaction can't be downgraded.
- Manual review has no verify action; review state is separate from provider status.
- Exports require `verifications:export`, are rate-limited, audited and protected against
  CSV formula injection.

## Receipt uploads

See [RECEIPTS.md](./RECEIPTS.md). Summary:

- File type decided by content (magic bytes); extensions and browser MIME ignored. Only
  JPEG, PNG and PDF. Size, page and pixel limits (decompression-bomb guard).
- PDFs with JavaScript, launch/submit actions, embedded files, XFA, rich media or
  encryption are rejected. Images are fully decoded and re-encoded (EXIF/GPS stripped,
  appended payloads dropped); PDFs are rasterised, so browsers never render uploaded files.
- Malware scanning with ClamAV (`clamd`), mandatory in production; scanner errors fail closed.
- Storage is private: AES-256-GCM with the object key as authenticated data (local), or a
  private S3 bucket with SSE. Keys are server-generated (no path traversal).
- Previews are served only through a permission- and tenant-checked endpoint with
  `nosniff`, `CSP: sandbox` and `no-store`.
- `POST /api/receipts` requires a same-origin `Origin` header (CSRF defence in depth) and
  checks `Content-Length` before parsing.
- Files and raw OCR text are deleted after `RECEIPT_RETENTION_DAYS`; receipt history is
  append-only (DB trigger).
- Receipts can never be VERIFIED on their own; only a provider-confirmed attempt is.
