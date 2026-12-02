# Phase 2 — Test report

_Date: 2026-12-02 · Environment: Linux, Node 22.23, PostgreSQL 16.15, Next.js 15.5.29 production build, Chromium (Playwright)_

## Verdict

**Tenant isolation: verified.** Every cross-tenant read, write, delete, invite, role
change, business switch and API call attempted in the suites below was refused or returned
only the caller's own data. Phase 3 can proceed.

| Suite                                                   | Result                                    |
| ------------------------------------------------------- | ----------------------------------------- |
| Integration (Vitest, real PostgreSQL)                   | ✅ **64 / 64** — 5 consecutive green runs |
| End-to-end (Playwright + raw HTTP against `next start`) | ✅ **35 / 35** — 4 consecutive green runs |
| Lint / format / env validation                          | ✅ clean                                  |
| Production build                                        | ✅ 25 routes + middleware                 |

Reproduce:

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

Both suites run against `TEST_DATABASE_URL`, which is migrated, wiped and re-seeded first.

## Defects found and fixed during testing

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                     | Severity          | Fix                                                                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Protected pages requested with a forged or revoked cookie returned **HTTP 200** (with a client-side redirect) instead of 307. No data leaked — the auth check still ran before any content rendered — but the status was wrong. Cause: the root `app/loading.jsx` wrapped the dashboard layout in a Suspense boundary, so the response began streaming before the redirect. | Medium            | Global loading states moved into the `(marketing)` and `(auth)` route groups. E2E now asserts a server-side 307.                                                         |
| 2   | Server actions that call `revalidatePath()` (e.g. **Invite member**) sometimes stayed "Sending…" forever in the browser, although the server completed the action and returned a correct payload (~1 in 3 attempts). Cause: a `loading.jsx` boundary around those pages (Next.js 15.5 behaviour).                                                                           | Medium (UX)       | Dashboard skeleton scoped to the overview route group, which has no mutations. 5/5 then 4 full E2E runs green. Documented under "Known issues" in `docs/DEVELOPMENT.md`. |
| 3   | "Sign out all other sessions" showed no confirmation: after revalidation the component that held the success message was unmounted (it only rendered when more than one session existed).                                                                                                                                                                                   | Low (UX)          | Component always renders; the button is disabled when there is nothing to revoke.                                                                                        |
| 4   | Env validation required SMTP whenever `NODE_ENV=production`, which is also true for every local `next build`.                                                                                                                                                                                                                                                               | Low               | New `APP_ENV` variable; SMTP is required when `APP_ENV` is `staging` or `production`.                                                                                    |
| 5   | `nodemailer@7` had a high-severity advisory (SMTP command injection).                                                                                                                                                                                                                                                                                                       | High (dependency) | Upgraded to `nodemailer@10.6.2`; API smoke-tested.                                                                                                                       |

## 1. Unauthorized access

| Check                                                                                                                          | Layer                                         | Result            |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- | ----------------- |
| `/dashboard/*` and `/onboarding` without a cookie → 307 to `/login?next=…`                                                     | E2E (HTTP)                                    | ✅                |
| Forged session cookie → 307 to `/login` from the **server** (not just middleware)                                              | E2E (HTTP)                                    | ✅ (after fix #1) |
| `/api/team`, `/api/business` without or with a forged cookie → 401                                                             | E2E (HTTP)                                    | ✅                |
| Revoked cookie replayed after logout → 401 (API), 307 (pages)                                                                  | E2E (HTTP)                                    | ✅                |
| Malformed / over-long / forged tokens rejected by the session service                                                          | Integration                                   | ✅                |
| `?next=` open-redirect attempts (`//evil`, `https://evil`, `/\evil`) land on `/dashboard`; a valid relative `next` is honoured | E2E (browser)                                 | ✅                |
| Every server action rejects callers without a session (401) or permission (403) before business logic (`runAction`)            | Code review + integration (services re-check) | ✅                |

## 2. Tenant isolation

Two independent businesses (A and B) with owners and members; every attempt uses real ids
from the other tenant.

| Check                                                                                                                                        | Layer                               | Result |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------ |
| Each session's context is bound to its own business                                                                                          | Integration, E2E                    | ✅     |
| Forged `active_business_id` on the session is ignored and self-heals                                                                         | Integration, E2E (DB tamper + HTTP) | ✅     |
| Switching into a business you don't belong to → 404 (same as non-existent), audited                                                          | Integration                         | ✅     |
| Listings (members, invitations, receiving accounts, audit log) contain only own-tenant rows                                                  | Integration, E2E                    | ✅     |
| Profile update with smuggled `id` / `businessId` changes only the caller's business                                                          | Integration                         | ✅     |
| Role change / removal of another tenant's member by id → 404, row unchanged                                                                  | Integration                         | ✅     |
| Revoke / resend of another tenant's invitation → 404                                                                                         | Integration                         | ✅     |
| Remove / set-default of another tenant's receiving account → 404                                                                             | Integration                         | ✅     |
| Creates are stamped with the session's business even if input says otherwise                                                                 | Integration                         | ✅     |
| Tenant-scoped client injects `business_id` into find/count/update/delete; explicit cross-tenant `where`/`data` throws `TenantViolationError` | Integration                         | ✅     |
| Every model with a `businessId` column is registered in `TENANT_MODELS` (schema drift guard)                                                 | Integration                         | ✅     |
| Removed member loses access on the very next request (still signed in, no business)                                                          | Integration                         | ✅     |
| Multi-business user sees each business independently after switching                                                                         | Integration, E2E                    | ✅     |
| `/api/team` member lists never overlap between tenants                                                                                       | E2E (HTTP)                          | ✅     |

## 3. Session expiration and management

| Check                                                                                     | Layer                                          | Result |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------- | ------ |
| Only HMAC-SHA256 of the token is stored; raw token never in DB                            | Integration, E2E                               | ✅     |
| Cookie is `__Host-` prefixed, `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`              | E2E                                            | ✅     |
| Absolute expiry (7 d): expired session rejected and deleted                               | Integration, E2E (browser redirected to login) | ✅     |
| Idle expiry (12 h) and sliding refresh of `last_active_at`                                | Integration                                    | ✅     |
| Suspended user's sessions are invalid immediately                                         | Integration                                    | ✅     |
| Logout deletes the server-side session                                                    | Integration, E2E                               | ✅     |
| Users can list sessions and revoke one / all others; cannot revoke another user's session | Integration, E2E                               | ✅     |

## 4. Password reset and credentials

| Check                                                                                       | Layer            | Result |
| ------------------------------------------------------------------------------------------- | ---------------- | ------ |
| Argon2id hash (m=19456, t=2, p=1); plain password never stored                              | Integration      | ✅     |
| Reset changes the password, **revokes all sessions**, burns the token, sends a notification | Integration, E2E | ✅     |
| Expired, reused and superseded reset links rejected                                         | Integration      | ✅     |
| Concurrent submissions of one reset token: exactly one succeeds                             | Integration      | ✅     |
| Unknown email: identical response, no email sent                                            | Integration, E2E | ✅     |
| Reset requests rate-limited per email                                                       | Integration      | ✅     |
| Change password requires the current password and revokes other sessions only               | Integration      | ✅     |

## 5. Login protection and verification

| Check                                                                                                      | Layer            | Result |
| ---------------------------------------------------------------------------------------------------------- | ---------------- | ------ |
| Same generic error for unknown email and wrong password                                                    | Integration, E2E | ✅     |
| 5 failed attempts lock the account for 15 min; correct password refused while locked; counter resets after | Integration, E2E | ✅     |
| Per-email (10/15 min) and per-IP (30/15 min) login rate limits                                             | Integration      | ✅     |
| Login blocked until email verified; resend offered                                                         | Integration, E2E | ✅     |
| Verification links single-use; expired / forged rejected; resend invalidates old link                      | Integration, E2E | ✅     |
| Registration with an existing email reveals nothing and creates nothing                                    | Integration      | ✅     |
| Server-side validation rejects weak passwords and invalid business data                                    | Integration      | ✅     |

## 6. Privilege escalation (RBAC)

| Check                                                                                                      | Layer                                  | Result |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------ |
| DB roles/permissions exactly match the catalogue; contexts carry the role's permission keys                | Integration                            | ✅     |
| `business:update` required to edit profile/settings (Finance, Developer, Verifier, Viewer refused)         | Integration, E2E (read-only form)      | ✅     |
| Receiving accounts: Finance can manage; Developer/Verifier/Viewer refused                                  | Integration                            | ✅     |
| Verifier cannot view the team (service 403, page "no access", API 403, nav hidden)                         | Integration, E2E                       | ✅     |
| Viewer/Developer cannot invite                                                                             | Integration                            | ✅     |
| Audit log limited to `audit:read`                                                                          | Integration                            | ✅     |
| Nobody can change their own role                                                                           | Integration, E2E (no control rendered) | ✅     |
| Admin cannot grant Owner/Admin by invite or role change                                                    | Integration                            | ✅     |
| Admin cannot demote or remove an Owner, or revoke an Owner-created Admin invitation                        | Integration                            | ✅     |
| Last owner cannot be demoted, removed or leave                                                             | Integration                            | ✅     |
| Role changes apply on the next request; stale elevated contexts are never reused                           | Integration, E2E                       | ✅     |
| Invitations: only the invited email can accept; single-use; revoked/expired rejected; re-invite supersedes | Integration                            | ✅     |

## 7. Functional flows (E2E, browser)

| Flow                                                                                                                                                       | Result |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 8-step onboarding wizard with per-step validation → "check your email"                                                                                     | ✅     |
| Persisted business, owner role, receiving account, chosen plan (Growth), ETB/ET defaults                                                                   | ✅     |
| Verify email → sign in → dashboard of the new business                                                                                                     | ✅     |
| Owner invites a Verifier from the Team page; invitee registers from the link and joins                                                                     | ✅     |
| Owner changes a member's role from the Team table                                                                                                          | ✅     |
| Cross-business invitation accepted while signed in; switcher lists both businesses and switches context                                                    | ✅     |
| Forgot password → reset → sign in with the new password                                                                                                    | ✅     |
| Account page lists devices; "Sign out all other sessions"                                                                                                  | ✅     |
| Sign out from the user menu                                                                                                                                | ✅     |
| Audit trail contains registration, verification, login success/failure/lockout, reset, logout, business creation, invitation created/accepted, role change | ✅     |
| Mobile (iPhone 13): wizard, dashboard, team, business, account render without horizontal overflow; mobile navigation opens                                 | ✅     |
| No uncaught browser errors during the run                                                                                                                  | ✅     |

## Not covered / follow-ups

- **Dependency advisories needing major upgrades** (`npm audit --omit=dev`):
  `zod` < 4.6.6 (memory exhaustion on oversized collections; inputs reach Zod only through
  size-capped server-action bodies), `prisma` / `@prisma/config` → `effect`, `deepmerge-ts`
  (CLI/config tooling), and `next` → `postcss` (XSS when stringifying untrusted CSS; PaySure
  processes no untrusted CSS). Schedule the Zod 4, Prisma 7 and Next 16 upgrades.
- Redis-backed rate limiting was exercised during development; the automated suites use the
  in-memory limiter (`REDIS_URL` empty) for determinism.
- Real SMTP delivery isn't tested (no mail server in CI); the transport is smoke-tested and
  the email contents are exercised through the `file` and `memory` transports.
- Not yet done: cross-browser (Firefox/Safari) runs, screen-reader audit, load testing,
  external penetration test.
