# PaySure

Multi-tenant payment verification SaaS. Businesses verify transactions through
authorized payment-provider integrations: transaction ID lookups, receipt
uploads with OCR extraction, a public developer API, usage billing and a
business dashboard. Launch market: Ethiopia, then international.

> **Status:** Phase 1 (foundation) complete. No payment verification is
> performed yet — see [PROJECT_STATUS.md](./PROJECT_STATUS.md).

## Tech stack

| Concern        | Choice                                                      |
| -------------- | ----------------------------------------------------------- |
| Framework      | Next.js 15 (App Router), React 19 — **JavaScript/JSX only** |
| Styling        | Tailwind CSS 4, shadcn/ui (new-york, JSX), Radix primitives |
| Icons / charts | Lucide, Recharts                                            |
| Database       | PostgreSQL 16 + Prisma ORM 6                                |
| Validation     | Zod (env, forms, server actions)                            |
| Auth (Phase 2) | Auth.js v5 — schema and config prepared                     |
| Queues         | Redis + BullMQ — connection and queue registry prepared     |
| Fonts          | Geist Sans / Geist Mono (self-hosted, no network at build)  |
| Quality        | ESLint 9 (flat config, `next/core-web-vitals`), Prettier    |

## Quick start

Requirements: Node.js ≥ 20.9 (22 recommended, see `.nvmrc`), PostgreSQL ≥ 14,
optionally Redis ≥ 6.

```bash
npm install
```

```bash
cp .env.example .env
```

Edit `.env` and set `DATABASE_URL` (and `AUTH_SECRET`, e.g. `openssl rand -base64 32`).

```bash
npm run env:check
```

```bash
npm run db:migrate
```

```bash
npm run dev
```

Open http://localhost:3000. Health check: http://localhost:3000/api/health.

### Creating a local database

```bash
sudo -u postgres psql -c "CREATE ROLE paysure WITH LOGIN PASSWORD 'choose-a-password' CREATEDB;"
```

```bash
sudo -u postgres createdb -O paysure paysure_dev
```

## Commands

| Command                | Purpose                                                          |
| ---------------------- | ---------------------------------------------------------------- |
| `npm run dev`          | Start the development server                                     |
| `npm run build`        | Production build                                                 |
| `npm start`            | Serve the production build                                       |
| `npm run lint`         | ESLint                                                           |
| `npm run lint:fix`     | ESLint with autofix                                              |
| `npm run format`       | Prettier (with Tailwind class sorting)                           |
| `npm run format:check` | Verify formatting (CI)                                           |
| `npm run env:check`    | Validate environment variables (prints names only)               |
| `npm run db:check`     | Verify PostgreSQL connectivity and applied migrations            |
| `npm run db:migrate`   | Create/apply a migration in development (`prisma migrate dev`)   |
| `npm run db:deploy`    | Apply pending migrations in production (`prisma migrate deploy`) |
| `npm run db:reset`     | Drop and recreate the dev database (destructive)                 |
| `npm run db:generate`  | Regenerate Prisma Client                                         |
| `npm run db:studio`    | Open Prisma Studio                                               |

## Environment variables

Validated by `lib/env/schema.mjs` at server start (`instrumentation.js`) and by
`npm run env:check`. Invalid configuration fails fast with the variable name —
values are never printed.

| Variable               | Required      | Description                                             |
| ---------------------- | ------------- | ------------------------------------------------------- |
| `DATABASE_URL`         | yes           | PostgreSQL connection string (`postgresql://…`)         |
| `AUTH_SECRET`          | in production | ≥ 32 chars; signs Auth.js sessions                      |
| `AUTH_URL`             | no            | Canonical app URL for Auth.js callbacks                 |
| `REDIS_URL`            | no (Phase 1)  | `redis://` or `rediss://`; enables BullMQ queues        |
| `LOG_LEVEL`            | no            | `debug` \| `info` \| `warn` \| `error` (default `info`) |
| `NEXT_PUBLIC_APP_URL`  | no            | Public base URL (default `http://localhost:3000`)       |
| `NEXT_PUBLIC_APP_NAME` | no            | Display name (default `PaySure`)                        |

`NODE_ENV` is set by Next.js. Only `NEXT_PUBLIC_*` values reach the browser;
`lib/env/index.js` is `server-only` so secrets cannot be bundled client-side.

## Project structure

```
app/
  (marketing)/          Landing page, legal placeholders (public site layout)
  (auth)/               /login, /register (split-screen auth layout)
  dashboard/            Dashboard shell, overview, module pages, loading/error/not-found
  api/health/           GET /api/health — DB + Redis readiness probe
  layout.jsx            Root layout (fonts, metadata, skip link, providers)
  loading.jsx error.jsx global-error.jsx not-found.jsx
components/
  ui/                   shadcn/ui primitives (button, card, input, sheet, dropdown, …)
  layout/               Marketing header (with mobile menu) and footer
  dashboard/            Sidebar, topbar, breadcrumbs, stat/chart cards, placeholders
  forms/                Form fields, password field, submit button, login/register forms
  marketing/            Landing page sections
  auth/                 Auth page header
  shared/               Logo, empty / error / loading states, page header
lib/
  db/                   Prisma client singleton
  env/                  Zod environment schema + validated server/public env
  auth/                 Auth.js config prep, RBAC permissions, session helper, server actions
  validation/           Zod schemas shared by client and server
  queue/                Redis connection + BullMQ queue registry
  config/               Site config and navigation (single source for menus)
  utils/                cn(), formatting helpers
services/               Server-side domain services (health checks)
hooks/                  useMediaQuery, useSidebar
types/                  JSDoc typedefs (no TypeScript)
prisma/                 schema.prisma + migrations
scripts/                env and DB check CLIs
docs/                   Architecture and development guides
```

More detail: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md),
[docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md).

## Adding shadcn/ui components

`components.json` is configured for JSX (`"tsx": false`):

```bash
npx shadcn@latest add dialog
```

## Security notes

- `.env*` files are git-ignored (except `.env.example`). Never commit secrets.
- Security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.mjs`.
- The health endpoint returns status/latency only — no hostnames, connection strings or stack traces.
- Error boundaries show a digest reference, never raw error messages.
