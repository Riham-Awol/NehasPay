# Development guide

## Database workflow

1. Edit `prisma/schema.prisma`.
2. `npm run db:migrate -- --name describe_change` — creates SQL in `prisma/migrations/`,
   applies it and regenerates the client.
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

1. Add/confirm its entry in `lib/config/navigation.js` (remove `phase` when it ships).
2. Replace the `ModulePlaceholder` in `app/dashboard/<module>/page.jsx`.
3. Put data access in `services/<module>.service.js` (import `server-only`, scope by
   organization).
4. Add Zod schemas to `lib/validation/`.
5. If it needs async work, add a queue name to `QUEUE_NAMES`.

## UI states

| State     | Global                                  | Dashboard                                                                | Component                             |
| --------- | --------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------- |
| Loading   | `app/loading.jsx`                       | `app/dashboard/loading.jsx` (skeletons)                                  | `Spinner`, `LoadingState`, `Skeleton` |
| Empty     | —                                       | module placeholders                                                      | `EmptyState`                          |
| Error     | `app/error.jsx`, `app/global-error.jsx` | `app/dashboard/error.jsx`                                                | `ErrorState`                          |
| Not found | `app/not-found.jsx` (unmatched URLs)    | `app/dashboard/not-found.jsx` (when a dashboard page calls `notFound()`) | —                                     |
