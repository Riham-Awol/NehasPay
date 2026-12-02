# PaySure — Project status

_Last updated: 2026-12-02 · Current phase: **4 — Manual payment verification & transaction management (complete)**_

## Phase 3 — Provider integration framework

| Item                                                                        | Status         | Notes                                                                                                                                 |
| --------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Provider catalogue with per-provider validation rules                       | ✅             | `lib/providers/catalogue.js` — reference format, currencies, amount limits, receiver types                                            |
| Adapter interface, registry, timeouts, error isolation                      | ✅             | `services/providers/` — adapters can't throw into the pipeline; missing facts stay `null`                                             |
| Pure evaluator (exact money, all facts required for VERIFIED)               | ✅             | `services/verification/evaluate.js`                                                                                                   |
| PaySure Sandbox test provider                                               | ✅             | Deterministic scenarios; labelled test data; disabled in production by default                                                        |
| Live provider adapters (telebirr, CBE Birr, Commercial Bank of Ethiopia, …) | ⏳ **Blocked** | Listed as "Integration pending". Needs provider authorization, API documentation and credentials — no real verification is simulated. |
| Per-business provider credentials vault                                     | ⏳             | Not specified yet; design once a provider's auth model is known                                                                       |

## Phase 4 — Manual verification & transaction management

| Requirement                                                                                                                               | Status | Where                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Verification form: provider, transaction ID, expected amount, currency, receiving account, external order ID, optional customer reference | ✅     | `/dashboard/verifications/new`                                                                   |
| Validation according to provider requirements (client + server)                                                                           | ✅     | `validateVerificationRequest`                                                                    |
| Results page with all 11 requested fields, provenance for each fact                                                                       | ✅     | `/dashboard/verifications/[id]` — "Confirmed by provider" / "Submitted by you" / "Not available" |
| History: search, filters, sorting, pagination                                                                                             | ✅     | `/dashboard/verifications` (URL-driven, 20 per page)                                             |
| Transaction detail with attempts timeline and review log                                                                                  | ✅     |                                                                                                  |
| Status badges (status, review state, sandbox)                                                                                             | ✅     | `components/verification/badges.jsx`                                                             |
| CSV and PDF export                                                                                                                        | ✅     | `/api/verifications/export` — filtered, audited, rate-limited                                    |
| Dashboard metrics: total, successful, failed, pending, duplicates, confirmed value, recent activity, daily trend                          | ✅     | Overview, with Live/Sandbox and period switches                                                  |
| Prevent duplicate verification processing                                                                                                 | ✅     | Unique key + VERIFIED short-circuit + processing claim; proven under 5-way concurrency           |
| Save every verification attempt                                                                                                           | ✅     | Immutable `verification_attempts` (DB trigger)                                                   |
| Never manually change unverified → VERIFIED                                                                                               | ✅     | No such action exists; DB trigger requires a provider-confirmed attempt                          |
| Log all manual review actions                                                                                                             | ✅     | Append-only `transaction_review_actions` + audit log                                             |
| Enforce business ownership                                                                                                                | ✅     | Tenant-scoped client on all new tables                                                           |
| Mobile responsive                                                                                                                         | ✅     | Card layout for history on small screens; verified no overflow                                   |
| `PHASE_4_TEST_REPORT.md`                                                                                                                  | ✅     |                                                                                                  |

New permissions: `verifications:review` and `verifications:export` (Owner, Admin, Finance Manager).

## Earlier phases

- **Phase 1** — foundation: Next.js, design system, layouts, Prisma/PostgreSQL. ✅
- **Phase 2** — authentication, onboarding, multi-tenancy, RBAC, team management. ✅

## Decisions to review

- **Sandbox instead of simulated live providers.** Without authorized provider access, live
  verification cannot be built honestly. The sandbox is the only selectable provider; its data
  is segregated (`environment = SANDBOX`), badged everywhere and excluded from live metrics.
- **Re-check** requires `verifications:create` (so Verifiers can retry pending payments) and is
  logged as a review action. Other review actions require `verifications:review`.
- **Rejecting** is allowed on any status — it is a business decision layered over the
  provider's verdict and never changes `status`.
- **Metrics count attempts** (every attempt is saved); confirmed value sums provider-confirmed
  amounts of VERIFIED payments, per currency.
- Cross-business duplicate detection (the same payment presented to two different merchants)
  is not done, to preserve tenant isolation; the receiver-account match covers the common
  fraud case.

## Known issues / follow-ups

- Live provider integrations — blocked on authorization (see above).
- Dependency advisories needing major upgrades: Zod 4, Prisma 7, Next.js 16.
- Business deletion would be blocked by the immutability triggers on attempts and review
  actions (intended for financial record retention); define a retention/archival policy.
- PDF export uses Latin-1 fonts; Amharic text is replaced with "?" (embed a Unicode font for i18n).
- Earlier follow-ups still open: KYB review, admin console, MFA, account deletion.

## Roadmap (proposed)

| Next           | Scope                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------- |
| Live providers | First authorized adapter, credentials management, contract tests                            |
| Receipts       | Uploads, OCR extraction on BullMQ workers, review queue                                     |
| Developer API  | Hashed API keys, `POST /v1/verifications` reusing this pipeline, webhooks, idempotency keys |
| Billing        | Usage metering from verification attempts, invoices                                         |
| Hardening      | MFA, KYB, observability, CI/CD, external pentest, Amharic                                   |
