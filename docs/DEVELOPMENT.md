# Development guide

## Database workflow

1. Edit `prisma/schema.prisma`.
2. `npm run db:migrate -- --name describe_change` — creates SQL in `prisma/migrations/`,
   applies it and regenerates the client. (`migrate dev` is interactive; in CI or
   non-interactive shells generate SQL with `prisma migrate diff --from-migrations …
--to-schema-datamodel … --script` and apply with `npm run db:deploy`.)
3. Commit the schema **and** the migration folder together.
4. Production/CI: `npm run db:deploy` (applies pending migrations only, never resets).

Conventions: cuid ids, `created_at`/`updated_at` on mutable tables, snake_case table and
column names via `@@map`/`@map`, indexes on every foreign key and tenant id.

## Code style

- JavaScript/JSX only. Use JSDoc typedefs from `types/` for editor hints.
- Imports use the `@/` alias (`jsconfig.json`).
- `npm run lint` and `npm run format:check` must pass before committing.
- Client components declare `"use client"` and stay as small as possible; data fetching
  happens in server components or services.
- Never render fabricated metrics. Use `StatCard value={null}` or `EmptyState` until a
  module supplies real data.

## Adding a dashboard module

1. Add/confirm its entry in `lib/config/navigation.js` with the `permission` that gates it
   (remove `phase` when it ships).
2. Replace the `ModulePlaceholder` in `app/dashboard/<module>/page.jsx`. Start the page with
   `const ctx = await requireTenantContext()` and render `<ForbiddenState />` when
   `!hasPermission(ctx, …)`.
3. Put data access in `services/<module>.service.js`: import `server-only`, begin every
   function with `assertPermission(ctx, PERMISSIONS.X)`, and use `tenantDb(ctx.business.id)`
   for business-owned tables.
4. New business-owned model? Give it a `businessId` and add it to `TENANT_MODELS` in
   `lib/db/tenant.js` (the isolation suite fails until you do).
5. New permission? Add it to `PERMISSION_CATALOGUE` and the relevant `SYSTEM_ROLES` in
   `lib/auth/permissions.js`, then run `npm run db:seed`.
6. Mutations are server actions in `lib/actions/` wrapped in `runAction(PERMISSION, fn)`;
   route handlers use `withApiPermission`.
7. Add integration tests for permission and tenant boundaries.
8. If it needs async work, add a queue name to `QUEUE_NAMES`.

## Testing

- `npm test` — Vitest integration suites in `tests/integration/` call services directly
  against a real PostgreSQL test database (`TEST_DATABASE_URL`). The database is migrated,
  **truncated** and re-seeded before every run; the script refuses to run unless the
  database name contains `test` and differs from `DATABASE_URL`. Emails are captured by the
  `memory` transport; `tests/helpers.js` extracts tokens from them.
- `npm run build && npm run test:e2e` — `tests/e2e/run.cjs` starts `next start` on port 3100
  against the test database with the `file` mail transport and drives Chromium plus raw HTTP
  requests. Set `E2E_SCREENSHOTS=<dir>` to save screenshots.
- Rate limits are in-memory without `REDIS_URL`; restart the dev server to clear them.

## Known issues

- **Loading boundaries and server actions (Next.js 15.5).** A `loading.jsx` that wraps a page
  whose server actions call `revalidatePath()` can leave the action transition pending
  forever (the server responds correctly but the client never commits). The dashboard's
  skeleton is therefore scoped to the overview route group, `app/dashboard/(overview)/`.
  Likewise, a root `app/loading.jsx` would wrap authenticated layouts and make their
  redirects stream as HTTP 200 instead of 307, so global loading states live in the
  `(marketing)` and `(auth)` groups. Re-test both before upgrading Next.js.

## UI states

| State     | Global                                          | Dashboard                                                                | Component                             |
| --------- | ----------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------- |
| Loading   | `(marketing)/loading.jsx`, `(auth)/loading.jsx` | `app/dashboard/(overview)/loading.jsx` (skeletons)                       | `Spinner`, `LoadingState`, `Skeleton` |
| Empty     | —                                               | module placeholders                                                      | `EmptyState`                          |
| Error     | `app/error.jsx`, `app/global-error.jsx`         | `app/dashboard/error.jsx`                                                | `ErrorState`                          |
| Not found | `app/not-found.jsx` (unmatched URLs)            | `app/dashboard/not-found.jsx` (when a dashboard page calls `notFound()`) | —                                     |
