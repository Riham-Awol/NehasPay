<div align="center">

# PaySure

**Multi-tenant payment verification SaaS: businesses verify transactions, receipts and transfers through authorized provider integrations.**

![Status](https://img.shields.io/badge/Status-In_Development-orange?style=for-the-badge)

![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=white) ![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

</div>

---
Multi-tenant payment verification SaaS. Businesses verify transactions through
authorized payment-provider integrations: transaction ID lookups, receipt
uploads with OCR extraction, a public developer API, usage billing and a
business dashboard. Launch market: Ethiopia, then international.

> **Status:** Phase 5 (receipt upload, OCR and provider verification) complete.
> Live provider integrations await authorization; the PaySure Sandbox provides clearly
> labelled test data — see [PROJECT_STATUS.md](./PROJECT_STATUS.md).

## Tech stack

| Concern        | Choice                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Framework      | Next.js 15 (App Router), React 19 — **JavaScript/JSX only**                                        |
| Styling        | Tailwind CSS 4, shadcn/ui (new-york, JSX), Radix primitives                                        |
| Icons / charts | Lucide, Recharts                                                                                   |
| Database       | PostgreSQL 16 + Prisma ORM 6                                                                       |
| Validation     | Zod (env, forms, server actions, services)                                                         |
| Authentication | Database sessions, Argon2id, email verification, RBAC — see [docs/SECURITY.md](./docs/SECURITY.md) |
| Rate limiting  | Redis (shared) with in-memory fallback                                                             |
| Email          | Nodemailer SMTP; console / file / memory transports for development and tests                      |
| Queues         | Redis + BullMQ — connection and queue registry prepared                                            |
| Tests          | Vitest integration tests on real PostgreSQL; Playwright end-to-end suite                           |
| Fonts          | Geist Sans / Geist Mono (self-hosted)                                                              |
| Quality        | ESLint 9 (flat config, `next/core-web-vitals`), Prettier                                           |

## Quick start

Requirements: Node.js ≥ 20.9 (22 recommended, see `.nvmrc`), PostgreSQL ≥ 14,
Tesseract 5 and Poppler (`pdftoppm`) for receipt OCR, optionally Redis ≥ 6 and ClamAV.

```bash
sudo apt-get install -y tesseract-ocr tesseract-ocr-eng poppler-utils clamav-daemon
```

```bash
npm install
```

```bash
cp .env.example .env
```

Edit `.env`: set `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -base64 32`) and, to run the
tests, `TEST_DATABASE_URL` (a separate database whose name contains `test`).

```bash
npm run env:check
```

```bash
npm run db:deploy
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Open http://localhost:3000 and choose **Get started**. With `MAIL_TRANSPORT=console` the
verification link is printed in the server log; with `MAIL_TRANSPORT=file` each email is
written as JSON to `.mail-outbox/`. Health check: http://localhost:3000/api/health.

### Creating local databases

```bash
sudo -u postgres psql -c "CREATE ROLE paysure WITH LOGIN PASSWORD 'choose-a-password' CREATEDB;"
```

```bash
sudo -u postgres createdb -O paysure paysure_dev
```

```bash
sudo -u postgres createdb -O paysure paysure_test
```

## Deployment

Docker image and a one-step Render Blueprint (web service + PostgreSQL): see
[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Commands

| Command                             | Purpose                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `npm run dev`                       | Start the development server                                                                   |
| `npm run build`                     | Production build                                                                               |
| `npm start`                         | Serve the production build                                                                     |
| `npm run lint` / `lint:fix`         | ESLint                                                                                         |
| `npm run format` / `format:check`   | Prettier (with Tailwind class sorting)                                                         |
| `npm run env:check`                 | Validate environment variables (prints names only)                                             |
| `npm run db:check`                  | Verify PostgreSQL connectivity and applied migrations                                          |
| `npm run db:migrate`                | Create/apply a migration in development (`prisma migrate dev`, interactive)                    |
| `npm run db:deploy`                 | Apply pending migrations (`prisma migrate deploy`)                                             |
| `npm run db:seed`                   | Sync roles and permissions into the database (idempotent)                                      |
| `npm run db:reset`                  | Drop and recreate the dev database (destructive)                                               |
| `npm run db:generate` / `db:studio` | Regenerate Prisma Client / open Prisma Studio                                                  |
| `npm test`                          | Integration tests — migrates, **wipes** and seeds `TEST_DATABASE_URL`                          |
| `npm run test:e2e`                  | Both E2E suites (run `npm run build` first); `test:e2e:auth` / `test:e2e:verification` run one |
| `npm run worker`                    | Build and start the background worker (receipt OCR queue + hourly retention purge)             |
| `npm run receipts:purge`            | One-off purge of receipt files past their retention period                                     |
| `npm run test:e2e:receipts`         | Receipts E2E suite only                                                                        |
| `npm run db:test:prepare`           | Migrate, wipe and seed the test database only                                                  |

## Environment variables

Validated by `lib/env/schema.mjs` at server start (`instrumentation.js`) and by
`npm run env:check`. Invalid configuration fails fast naming the variable — values are
never printed.

| Variable                  | Required    | Description                                                                                                            |
| ------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | yes         | PostgreSQL connection string                                                                                           |
| `AUTH_SECRET`             | yes         | ≥ 32 chars. HMAC key for session, email, reset and invitation tokens. Rotating it signs everyone out.                  |
| `APP_ENV`                 | no          | `development` \| `test` \| `staging` \| `production`. Staging and production require SMTP.                             |
| `MAIL_TRANSPORT`          | no          | `console` (default) \| `file` \| `memory` \| `smtp`                                                                    |
| `MAIL_FROM`               | no          | Sender address                                                                                                         |
| `MAIL_OUTBOX_DIR`         | no          | Folder used by the `file` transport (default `.mail-outbox`, git-ignored)                                              |
| `SMTP_URL`                | with `smtp` | `smtp://` or `smtps://` URL including credentials                                                                      |
| `TRUST_PROXY`             | no          | `true` only behind a reverse proxy that sets `X-Forwarded-For`                                                         |
| `REDIS_URL`               | no          | Shared rate-limit counters and BullMQ queues                                                                           |
| `LOG_LEVEL`               | no          | `debug` \| `info` \| `warn` \| `error`                                                                                 |
| `NEXT_PUBLIC_APP_URL`     | no          | Public base URL, used in email links (inlined at build time)                                                           |
| `NEXT_PUBLIC_APP_NAME`    | no          | Display name                                                                                                           |
| `ENABLE_SANDBOX_PROVIDER` | no          | `true` / `false`. Default: enabled unless `APP_ENV=production`                                                         |
| `PROVIDER_TIMEOUT_MS`     | no          | Provider call timeout in ms (default 10000)                                                                            |
| Receipt settings          | —           | Storage, scanning, OCR, limits and retention — see [docs/RECEIPTS.md](./docs/RECEIPTS.md#configuration-and-operations) |
| `TEST_DATABASE_URL`       | for tests   | Dedicated test database (wiped on every test run)                                                                      |

`NODE_ENV` is set by Next.js. Only `NEXT_PUBLIC_*` values reach the browser;
`lib/env/index.js` is `server-only`, so secrets cannot be bundled client-side.

## Project structure

```
app/
  (marketing)/      Landing page, legal placeholders
  (auth)/           /login, /forgot-password, /reset-password, /verify-email, /invite/[token]
  (onboarding)/     /register (8-step wizard), /onboarding (create another business)
  dashboard/        Overview metrics, verifications (form, history, detail), providers,
                    business profile, team, roles, settings, account, audit log,
                    and placeholders for later modules
  api/              /health, /business, /team, /verifications/export (RBAC-guarded)
middleware.js       Optimistic redirect to /login when there is no session cookie
components/
  ui/               shadcn/ui primitives (button, card, dialog, select, table, sheet, …)
  layout/           Marketing header and footer
  dashboard/        Shell, sidebar, business switcher, user menu, cards
  onboarding/       Multi-step wizard, stepper, step components
  forms/            Form fields, inline actions, auth forms
  business/ team/ account/   Feature components for dashboard pages
  marketing/ auth/ shared/   Landing sections, auth header, empty/error/forbidden states
lib/
  actions/          Server actions (thin wrappers over services)
  auth/             Session cookies, RBAC wrappers, guards, permission catalogue
  db/               Prisma client + tenant-scoped client (tenant.js)
  security/         Argon2id, token HMAC, rate limiting, request metadata
  mail/             Mail transports and templates
  validation/       Zod schemas shared by client and server
  providers/        Provider catalogue and validation rules (client-safe)
  export/           CSV and PDF exporters
  env/ config/ queue/ utils/
services/           Domain logic: auth, session, tenant, business, team, audit, health,
                    verification, transactions, receipt, providers/, receipts/ (validation,
                    scanning, storage, pages, extraction), ocr/ (Tesseract, Cloud Vision)
prisma/             schema.prisma, migrations, seed (roles and permissions)
tests/
  integration/      Vitest suites (auth, sessions, tenant isolation, RBAC, verification)
  e2e/              Playwright + HTTP suites (run, verification, receipts) + harness
  fixtures/         Generated receipt files (PDF/PNG/JPEG, malicious samples)
workers/            BullMQ receipt worker (bundled to dist/worker.mjs)
docs/               Architecture, development and security guides
```

More detail: [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md),
[docs/SECURITY.md](./docs/SECURITY.md), [docs/VERIFICATION.md](./docs/VERIFICATION.md),
[docs/RECEIPTS.md](./docs/RECEIPTS.md), [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md).

## Adding shadcn/ui components

`components.json` is configured for JSX (`"tsx": false`):

```bash
npx shadcn@latest add tabs
```

## Security notes

- `.env*` files are git-ignored (except `.env.example`). Never commit secrets.
- Authentication, tenant isolation and RBAC are documented in [docs/SECURITY.md](./docs/SECURITY.md).
- Security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.mjs`.
- The health endpoint returns status and latency only — no hostnames, connection strings or stack traces.
- Error boundaries show a digest reference, never raw error messages.

---

## 👩‍💻 Author

**Riham Awol**: Full-Stack Developer

[![GitHub](https://img.shields.io/badge/GitHub-Riham--Awol-181717?style=flat-square&logo=github)](https://github.com/Riham-Awol) [![Portfolio](https://img.shields.io/badge/Portfolio-Visit-E11D48?style=flat-square&logo=googlechrome&logoColor=white)](https://portfolio-psi-five-pybfliaesh.vercel.app)
