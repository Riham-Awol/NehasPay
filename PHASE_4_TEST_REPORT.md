# Phase 4 — Test report (incl. Phase 3 provider framework)

_Date: 2026-12-02 · Environment: Linux, Node 22.23, PostgreSQL 16.15, Next.js 15.5.29 production build, Chromium (Playwright)_

## Verdict

All Phase 4 requirements are implemented and verified. Every business rule — duplicate
prevention, saving every attempt, no manual promotion to VERIFIED, review logging and business
ownership — is enforced in application code **and** by database constraints/triggers, and is
covered by automated tests.

**Important scope note:** no live payment provider is integrated. Live providers require
authorization and API documentation that the project doesn't have yet, so they are listed as
"Integration pending" and cannot be selected. All verifications in testing used the
**PaySure Sandbox** test provider, whose results are simulated, stored as `SANDBOX` and
labelled as test data everywhere.

| Suite                                                | Result                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Integration (Vitest, real PostgreSQL)                | ✅ **108 / 108** (44 new in `verification.test.js`; all 64 Phase 2 tests still pass) |
| Verification E2E (`tests/e2e/verification.cjs`)      | ✅ **30 / 30** — 5 consecutive green runs                                            |
| Auth / tenancy E2E (`tests/e2e/run.cjs`, regression) | ✅ **35 / 35**                                                                       |
| Lint / format / env validation / production build    | ✅                                                                                   |

Reproduce:

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

## Defects found and fixed during testing

| #   | Finding                                                                                                                                                                                            | Fix                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A provider amount with sub-cent precision (`1500.001`) crashed the evaluator. Rounding it would wrongly verify an inexact amount.                                                                  | Trailing zeros are accepted; any other extra precision makes the amount _unconfirmable_ (`null` → never VERIFIED). Tests added. |
| 2   | The verification-volume chart drew no lines: Recharts passed `var(--chart-1)` as an SVG presentation attribute, which browsers don't resolve (latent since Phase 1; the chart had never had data). | Concrete colours matching the design tokens.                                                                                    |
| 3   | Chart animation meant screenshots and reduced-motion users saw a partially drawn line.                                                                                                             | Animation disabled for the financial chart.                                                                                     |
| 4   | Disabled pagination button and the transaction-ID field had layout/typography glitches.                                                                                                            | Fixed (`inputClassName` prop added to `FormField`).                                                                             |

## 1. Manual verification form

| Check                                                                                         | Layer            | Result |
| --------------------------------------------------------------------------------------------- | ---------------- | ------ |
| Provider selector: sandbox selectable; pending live providers shown but disabled              | E2E              | ✅     |
| Required fields (transaction ID, amount, receiving account, order ID) validated               | E2E, integration | ✅     |
| Transaction ID checked against the provider's documented format; normalised (trim/upper-case) | E2E, integration | ✅     |
| Amount: positive, ≤ 2 decimals, within provider min/max                                       | E2E, integration | ✅     |
| Currency must be supported by the provider                                                    | Integration      | ✅     |
| Receiving account must belong to the business and be a type the provider pays into            | Integration      | ✅     |
| Pending (unauthorised) providers rejected server-side even if submitted directly              | Integration      | ✅     |
| Customer reference optional                                                                   | Integration      | ✅     |
| Sandbox guide fills documented test IDs                                                       | E2E              | ✅     |

## 2. Results page

| Check                                                                                                                                                                                                        | Result |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| All 11 requested fields present (status, reference, provider, actual amount, expected amount, currency, payment date, receiver match, duplicate status, verification timestamp, provider evidence reference) | ✅     |
| Each fact labelled **Confirmed by provider**, **Submitted by you**, **Recorded by PaySure** or **Not available**                                                                                             | ✅     |
| Provider error: actual amount, payment date and evidence shown as "Not available", matches as "Not confirmed" — nothing inferred                                                                             | ✅     |
| Duplicate attempt: headline "Duplicate — not processed"; original facts labelled "Confirmed by provider (original verification)"                                                                             | ✅     |
| Sandbox banner on sandbox transactions                                                                                                                                                                       | ✅     |
| Attempts timeline (each attempt viewable) and review log                                                                                                                                                     | ✅     |

## 3. Business rules

| Rule                             | How it was tested                                                                                                                                                   | Result |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| **Prevent duplicate processing** | Re-submitting a verified payment (different order ID) → `DUPLICATE`, provider called once, original order kept                                                      | ✅     |
|                                  | 5 concurrent submissions of one new payment → exactly 1 processed, 4 `DUPLICATE`, provider called once                                                              | ✅     |
|                                  | Case/whitespace variants of a reference are detected as the same payment                                                                                            | ✅     |
|                                  | Stale processing claim (crashed request) expires; live claim blocks                                                                                                 | ✅     |
|                                  | Same reference in two different businesses is processed independently                                                                                               | ✅     |
| **Save every attempt**           | Every scenario (verified, mismatch ×2, pending, failed, not found, provider error, duplicate, re-check) creates an attempt; counts reconcile with dashboard metrics | ✅     |
|                                  | DB rejects UPDATE and DELETE on `verification_attempts`                                                                                                             | ✅     |
| **Never manually set VERIFIED**  | Review schema rejects `VERIFY`, `VERIFIED`, `APPROVE`, `SET_STATUS`                                                                                                 | ✅     |
|                                  | Flag → note → reject → reopen leaves `status` unchanged                                                                                                             | ✅     |
|                                  | DB rejects `status = VERIFIED` without an attempt, and when pointing at a non-VERIFIED attempt                                                                      | ✅     |
|                                  | DB rejects downgrading a VERIFIED transaction                                                                                                                       | ✅     |
|                                  | Only a provider-confirmed re-check turns `PROVIDER_ERROR` into `VERIFIED`                                                                                           | ✅     |
|                                  | UI exposes no verify/approve control (E2E asserts none exist)                                                                                                       | ✅     |
| **Log manual review actions**    | Note, flag, reject, reopen and re-check each create a review-log row (with from/to state and actor) and an audit-log entry                                          | ✅     |
|                                  | DB rejects UPDATE and DELETE on `transaction_review_actions`                                                                                                        | ✅     |
|                                  | Invalid transitions (reopen when not rejected; reject without reason) refused                                                                                       | ✅     |
| **Enforce business ownership**   | Another business: detail → 404, review/re-check → NOT_FOUND, history and CSV exclude your rows, metrics unaffected                                                  | ✅     |
|                                  | Verifying against another business's receiving account refused                                                                                                      | ✅     |
|                                  | New tables registered with the tenant-scoped client (schema drift test)                                                                                             | ✅     |

## 4. Permissions

| Role            | Verify                          | Re-check | Review          | Export  | Read | Result |
| --------------- | ------------------------------- | -------- | --------------- | ------- | ---- | ------ |
| Owner / Admin   | ✓                               | ✓        | ✓               | ✓       | ✓    | ✅     |
| Finance Manager | ✓                               | ✓        | ✓               | ✓       | ✓    | ✅     |
| Verifier        | ✓                               | ✓        | ✗               | ✗       | ✓    | ✅     |
| Viewer          | ✗ (page "no access", no button) | ✗        | ✗ (no controls) | ✗ (403) | ✓    | ✅     |
| Signed out      | —                               | —        | —               | 401     | —    | ✅     |

## 5. History

| Check                                                                            | Result |
| -------------------------------------------------------------------------------- | ------ |
| Pagination: 24 transactions → 20 + 4; out-of-range page clamps to last           | ✅     |
| Search across transaction ID, order ID and customer reference (case-insensitive) | ✅     |
| Filters: status, provider, environment, review state, date range                 | ✅     |
| Sorting: newest, oldest, amount ↑/↓, status                                      | ✅     |
| Invalid query parameters fall back to safe defaults                              | ✅     |
| Row opens transaction detail; mobile uses a card layout                          | ✅     |

## 6. Exports

| Check                                                                                          | Result |
| ---------------------------------------------------------------------------------------------- | ------ |
| CSV: header + one row per filtered transaction; filters respected; UTF-8 BOM; RFC 4180 quoting | ✅     |
| CSV formula injection neutralised (`=HYPERLINK(...)` → `'=HYPERLINK(...)`)                     | ✅     |
| PDF: valid multi-page A4 report; non-Latin-1 text replaced safely                              | ✅     |
| History-page buttons download `.csv` / `.pdf`                                                  | ✅     |
| Exports audited; rate-limited; 403 for Viewer, 401 signed out                                  | ✅     |

## 7. Dashboard metrics

| Check                                                                                                                                | Result |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Total, successful, failed, pending and duplicate counts equal the saved attempts by outcome (E2E reconciles UI against the database) | ✅     |
| Confirmed payment value = sum of provider-confirmed amounts of VERIFIED payments, per currency                                       | ✅     |
| Recent activity lists latest attempts with status and link                                                                           | ✅     |
| Daily trend chart reflects verified / failed attempts                                                                                | ✅     |
| Live and sandbox data separated; live view explains when only sandbox data exists                                                    | ✅     |
| Period switch (7 / 30 / 90 days / all time)                                                                                          | ✅     |

## 8. Mobile

Verification form, history (cards), transaction detail and dashboard render without
horizontal overflow on iPhone 13 emulation; no uncaught browser errors in any run.

## Not covered / follow-ups

- **Live providers:** no real provider API was exercised. Each live adapter will need
  contract tests against recorded provider responses and a sandbox from the provider.
- PDF export cannot render Amharic (Latin-1 fonts); embed a Unicode font for localisation.
- Load testing of concurrent verification under real provider latency.
- Dependency advisories needing major upgrades (Zod 4, Prisma 7, Next.js 16) remain open
  (see Phase 2 report); `pdf-lib` added no new advisories.
