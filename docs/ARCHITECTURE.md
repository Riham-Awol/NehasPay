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

## Multi-tenancy

`Organization` is the tenant. Users join organizations through `Membership` with a
`MembershipRole` (OWNER, ADMIN, DEVELOPER, ANALYST, VIEWER). Rules for future models:

1. Every tenant-owned table has a non-null `organizationId` with an index.
2. Services take the organization id from the authenticated session — never from
   request bodies — and always filter by it.
3. Permission checks use `hasPermission(role, PERMISSION)` from `lib/auth/permissions.js`.
4. Security-relevant actions write an `AuditLog` row (append-only).

## Authentication (Phase 2 plan)

The Prisma schema contains the Auth.js adapter models (`User`, `Account`, `Session`,
`VerificationToken`). `lib/auth/config.js` holds the edge-safe config (routes, JWT session,
`authorized` callback protecting `/dashboard`). Phase 2 adds `auth.js` with `NextAuth(...)`,
the `[...nextauth]` route handler, `middleware.js`, password hashing and replaces the body
of `getCurrentUser()` in `lib/auth/session.js`. Login/register server actions in
`lib/auth/actions.js` already validate input server-side and currently return an explicit
"not enabled" result.

## Background jobs (Redis + BullMQ)

- `lib/queue/connection.js` — lazily-created shared IORedis connection
  (`maxRetriesPerRequest: null`, as BullMQ requires). Returns `null` without `REDIS_URL`.
- `lib/queue/queues.js` — `QUEUE_NAMES` registry (receipt OCR, verification, webhook
  delivery, usage metering, email), default retry/backoff policy, `getQueue(name)`.
- Workers will run as a **separate Node process** (`workers/` entrypoint, planned), not
  inside Next.js request handlers, so OCR and provider calls never block web requests.

## Data model (Phase 1)

| Table                 | Purpose                                                  |
| --------------------- | -------------------------------------------------------- |
| `users`               | Identity; optional `password_hash`, status               |
| `accounts`            | OAuth accounts (Auth.js)                                 |
| `sessions`            | DB sessions (Auth.js, if DB strategy is chosen)          |
| `verification_tokens` | Email verification / magic links (Auth.js)               |
| `organizations`       | Tenants; country `ET`, currency `ETB`, timezone defaults |
| `memberships`         | User ↔ organization with role                            |
| `audit_logs`          | Append-only security/audit trail                         |

Verification, receipts, providers, API keys, usage and billing models are deferred to
their phases so they are designed against real provider requirements.

## Design system

Tokens live in `app/globals.css` (`:root` CSS variables exposed to Tailwind via
`@theme inline`). Palette: deep navy (`primary`, `sidebar`, `navy-*`), blue accent (`brand`,
`ring`, `chart-1`), white `background`, light-grey `surface`/`muted`, plus semantic
`success`/`warning`/`destructive`. Components only use semantic tokens. Typography is
Geist Sans / Geist Mono. Focus rings are always visible on keyboard focus, and
`prefers-reduced-motion` disables animations.
