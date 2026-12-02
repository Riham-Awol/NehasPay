# Phase 1 — Test report

_Date: 2026-12-02 · Environment: Linux, Node 22.23, npm 10.9, PostgreSQL 16.15, Redis (local), Chromium (Playwright)_

## Summary

| Area                              | Result                         |
| --------------------------------- | ------------------------------ |
| Environment validation            | ✅ Pass                        |
| PostgreSQL connection             | ✅ Pass                        |
| Prisma migration                  | ✅ Pass                        |
| Lint                              | ✅ Pass (0 errors, 0 warnings) |
| Formatting                        | ✅ Pass                        |
| Production build                  | ✅ Pass (17 routes)            |
| HTTP route checks                 | ✅ 9/9                         |
| Browser checks (desktop + mobile) | ✅ 20/20                       |

## 1. Tooling

| Check           | Command                                              | Result                                                                 |
| --------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- |
| Env validation  | `npm run env:check`                                  | `✓ server environment is valid`, `✓ public environment is valid`       |
| DB connectivity | `npm run db:check`                                   | `✓ Connected to PostgreSQL` · PostgreSQL 16.15 · applied migrations: 1 |
| Migration       | `npx prisma migrate dev --name init`                 | `20261202082725_init` created and applied; client generated            |
| Lint            | `npm run lint`                                       | no output (clean)                                                      |
| Format          | `npx prettier --write .` then `npm run format:check` | clean                                                                  |
| Build           | `npm run build`                                      | compiled successfully; 17 routes generated                             |

## 2. HTTP checks (`npm start`, production build)

| Route                      | Expected | Actual |
| -------------------------- | -------- | ------ |
| `/`                        | 200      | 200    |
| `/login`                   | 200      | 200    |
| `/register`                | 200      | 200    |
| `/dashboard`               | 200      | 200    |
| `/dashboard/verifications` | 200      | 200    |
| `/dashboard/team`          | 200      | 200    |
| `/terms`                   | 200      | 200    |
| `/does-not-exist`          | 404      | 404    |
| `/dashboard/nope`          | 404      | 404    |

`GET /api/health`:

```json
{
  "status": "ok",
  "checks": {
    "database": { "status": "up", "latencyMs": 54 },
    "redis": { "status": "up", "latencyMs": 0 }
  }
}
```

Response headers include `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`; `X-Powered-By` is removed.

## 3. Browser checks (Playwright / Chromium)

Viewports: desktop 1440×900 and mobile iPhone 13 emulation (390×844).

| #     | Check                                                                                                  | Result |
| ----- | ------------------------------------------------------------------------------------------------------ | ------ |
| 1–6   | Desktop: `/`, `/login`, `/register`, `/dashboard`, `/dashboard/receipts`, 404 — no horizontal overflow | ✅     |
| 7     | Dashboard system-status card shows PostgreSQL "Operational" (live query)                               | ✅     |
| 8     | Sidebar collapses to icon rail and expands again                                                       | ✅     |
| 9     | Register: empty submit shows server-side field errors incl. terms checkbox                             | ✅     |
| 10    | Register: entered values (name, business, email) survive a failed submit; passwords are not echoed     | ✅     |
| 11    | Register: valid submit returns honest "Account access is not enabled yet" message                      | ✅     |
| 12    | Login: invalid email shows validation error                                                            | ✅     |
| 13–18 | Mobile: same six pages — no horizontal overflow                                                        | ✅     |
| 19    | Mobile marketing menu (sheet) opens with navigation links                                              | ✅     |
| 20    | Mobile dashboard drawer opens, navigates to Team, closes on navigation                                 | ✅     |

Console errors: none, other than the expected `404` resource errors on the not-found page.

Screenshots were reviewed visually for the landing page, dashboard overview, mobile
dashboard drawer and mobile registration form.

## 4. Not tested / out of scope

- Authentication flows (not enabled in Phase 1).
- Payment verification, OCR, API, billing (not built).
- Cross-browser (Firefox/Safari) and screen-reader testing — recommended before launch.
- Load/performance testing.
