# Architecture

## Layers

```
app/ (routes, layouts)  →  components/ (UI)  →  services/ (domain logic, server-only)
                                              →  lib/ (db, env, auth, queue, validation)
```

- **Route files stay thin.** Pages compose components; data access lives in `services/`.
- **Server-only boundaries.** `lib/env`, `lib/db`, `lib/queue`, `lib/auth/session` and
  `services/*` import `server-only`, so accidental client imports fail the build.
- **Validation once, used twice.** Zod schemas in `lib/validation` run in the browser
  (future client-side checks) and in server actions (authoritative).
- **Configuration-driven navigation.** `lib/config/navigation.js` feeds the sidebar,
  mobile drawer, breadcrumbs and module placeholders. Each unbuilt module carries a
  `phase` number and is labelled "Soon".

## Request flow (authenticated)

```
browser ──cookie──▶ middleware.js            optimistic: no cookie → /login?next=…
                    │
                    ▼
        app/dashboard/layout.jsx            requireTenantContext()
                    │                         ├─ validateSessionToken()  (services/session.service)
                    │                         └─ resolveTenantContext()  (services/tenant.service)
                    ▼                              → { user, session, business, role, permissions }
   page / server action / route handler     runAction(perm) · withApiPermission(perm)  (lib/auth/rbac)
                    │
                    ▼
               services/*.service.js         assertPermission(ctx) + tenantDb(ctx.business.id)
```

See [SECURITY.md](./SECURITY.md) for the full security model.

## Multi-tenancy

`Business` is the tenant. Users join businesses through `Membership`, which points at a
`Role`; roles grant `Permission`s via `RolePermission`. A user can belong to many
businesses; the session row stores which one is active and it is re-validated on every
request. Rules for new code:

1. Every business-owned table has a non-null, indexed `businessId` and is added to
   `TENANT_MODELS` in `lib/db/tenant.js` (a test fails otherwise).
2. Services receive `ctx` (built from the session) and access business-owned data only via
   `tenantDb(ctx.business.id)`. Never accept a business id from request input.
3. Every service function starts with `assertPermission(ctx, PERMISSIONS.X)`.
4. Security-relevant actions call `recordAudit(...)`.

## Authentication

Custom, database-backed sessions (`services/session.service.js`) rather than Auth.js. The
requirements — server-side session listing and revocation, idle + absolute expiry,
revoke-all on password reset, account lockout — need database sessions, and Auth.js's
credentials provider only supports stateless JWT sessions. The `users` table keeps an
`image` column and the design leaves room to add OAuth providers later (an `accounts`
table can be reintroduced alongside these sessions).

| Module                         | Responsibility                                                                    |
| ------------------------------ | --------------------------------------------------------------------------------- |
| `services/auth.service.js`     | register + onboarding, email verification, login & lockout, password reset/change |
| `services/session.service.js`  | create / validate / list / revoke sessions                                        |
| `services/tenant.service.js`   | resolve tenant context, switch business                                           |
| `services/business.service.js` | business creation, profile, settings, receiving accounts                          |
| `services/team.service.js`     | members, roles, invitations (incl. escalation rules)                              |
| `services/audit.service.js`    | append and list audit entries                                                     |
| `lib/auth/session.js`          | Next.js glue: cookies, `getTenantContext`, `requireTenantContext`                 |
| `lib/auth/rbac.js`             | action / route-handler wrappers (401/403)                                         |
| `lib/auth/guard.js`            | `assertPermission`, rank checks (pure)                                            |
| `lib/auth/permissions.js`      | permission + role catalogue (seeded into DB)                                      |
| `lib/security/*`               | Argon2id, token HMAC, rate limiting, request metadata                             |
| `lib/mail/*`                   | console / file / memory / SMTP transports and templates                           |

## Background jobs (Redis + BullMQ)

- `lib/queue/connection.js` — lazily-created shared IORedis connection
  (`maxRetriesPerRequest: null`, as BullMQ requires). Returns `null` without `REDIS_URL`.
- `lib/queue/queues.js` — `QUEUE_NAMES` registry (receipt OCR, verification, webhook
  delivery, usage metering, email), default retry/backoff policy, `getQueue(name)`.
- Workers will run as a **separate Node process** (`workers/` entrypoint, planned), not
  inside Next.js request handlers, so OCR and provider calls never block web requests.

## Data model

| Table                                      | Purpose                                                                                                              |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `users`                                    | Identity, Argon2id hash, lockout counters, verification timestamp                                                    |
| `sessions`                                 | Hashed session tokens, active business, IP / UA, expiry                                                              |
| `email_verification_tokens`                | Hashed, single-use, 24 h                                                                                             |
| `password_reset_tokens`                    | Hashed, single-use, 1 h                                                                                              |
| `permissions`, `roles`, `role_permissions` | RBAC catalogue (seeded)                                                                                              |
| `businesses`                               | Tenants: profile, type, industry, country, currency, timezone, plan, status                                          |
| `memberships`                              | User ↔ business with role (`business_id`)                                                                            |
| `invitations`                              | Hashed token, role, status, expiry (`business_id`); one pending invite per email per business (partial unique index) |
| `receiving_accounts`                       | Where the business receives payments (`business_id`)                                                                 |
| `audit_logs`                               | Append-only trail (`business_id` nullable for user-level events); immutability enforced by trigger                   |

## Design system

Tokens live in `app/globals.css` (`:root` CSS variables exposed to Tailwind via
`@theme inline`). Palette: deep navy (`primary`, `sidebar`, `navy-*`), blue accent (`brand`,
`ring`, `chart-1`), white `background`, light-grey `surface`/`muted`, plus semantic
`success`/`warning`/`destructive`. Components only use semantic tokens. Typography is
Geist Sans / Geist Mono. Focus rings are always visible on keyboard focus, and
`prefers-reduced-motion` disables animations.
