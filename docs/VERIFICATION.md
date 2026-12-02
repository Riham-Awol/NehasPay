# Payment verification

How PaySure turns "the customer says they paid" into a provider-confirmed result.

## Flow

```
Verification form ──▶ submitVerification (services/verification.service.js)
   │  validateVerificationRequest — provider rules (lib/validation/verification.js)
   ▼
find-or-create PaymentTransaction  (unique: business + provider + reference)
   │  already VERIFIED?  ──yes──▶ save DUPLICATE attempt, stop (provider not called)
   ▼
claim processing lock (UPDATE … WHERE lock expired)   ──lost──▶ save DUPLICATE attempt, stop
   ▼
callProvider(adapter, timeout)  →  evaluateProviderResult  (pure)
   ▼
transaction: INSERT VerificationAttempt (immutable) + UPDATE PaymentTransaction state
```

## Outcomes

| Outcome          | Meaning                                                                                                             | Counted as |
| ---------------- | ------------------------------------------------------------------------------------------------------------------- | ---------- |
| `VERIFIED`       | Provider confirmed a **completed** payment and amount (exact to the cent), currency and receiving account all match | Successful |
| `MISMATCH`       | Completed payment found, but amount, currency or receiver differs                                                   | Failed     |
| `NOT_FOUND`      | Provider has no such transaction                                                                                    | Failed     |
| `FAILED`         | Provider reports the payment failed or was reversed                                                                 | Failed     |
| `PENDING`        | Not settled yet, or the provider didn't confirm a required fact                                                     | Pending    |
| `PROVIDER_ERROR` | Timeout / unavailable / adapter error                                                                               | Pending    |
| `DUPLICATE`      | Not processed: already verified, or another submission is processing it                                             | Duplicate  |

A fact the provider doesn't return is stored as `NULL` and shown as **Not available** — it
never counts as a match. Provider amounts with sub-cent precision are treated as
unconfirmable rather than rounded.

## Business rules and where they are enforced

| Rule                          | Application                                                                                                                        | Database                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save every attempt            | Every path (including duplicates and errors) inserts a `verification_attempts` row                                                 | Trigger blocks UPDATE/DELETE of attempts                                                                                                                             |
| Prevent duplicate processing  | Unique transaction per business/provider/reference; VERIFIED short-circuit; processing claim with 60 s expiry                      | Unique index `(business_id, provider_code, transaction_reference)`                                                                                                   |
| Never manually set VERIFIED   | Review actions are `NOTE`, `FLAG`, `UNFLAG`, `REJECT`, `REOPEN` (+ `RECHECK`, which asks the provider). There is no verify action. | Trigger: `status = VERIFIED` requires `verified_attempt_id` → a `VERIFIED` attempt of the same transaction; a verified transaction can't be downgraded or re-pointed |
| Log all manual review actions | `transaction_review_actions` row + `audit_logs` entry for every review action and re-check                                         | Trigger blocks UPDATE/DELETE of review actions                                                                                                                       |
| Enforce business ownership    | All reads/writes via `tenantDb(ctx.business.id)`; receiving account must belong to the business                                    | `business_id` on all three tables, registered in `TENANT_MODELS`                                                                                                     |

**Review state vs. status.** `status` is the provider's verdict; `review_state`
(`NONE` / `FLAGGED` / `REJECTED`) is the business's decision layered on top. A reviewer
can reject even a verified payment (e.g. suspected fraud), but nobody can promote an
unverified one.

## Providers

`lib/providers/catalogue.js` holds client-safe metadata and validation rules;
`services/providers/` holds adapters. Adding a live provider:

1. Obtain authorization and API documentation from the provider.
2. Set its catalogue entry's `availability: "live"` with the documented `transactionId`
   pattern, currencies, receiver types and amount limits.
3. Implement an adapter returning `FOUND` / `NOT_FOUND` / `ERROR` (see
   `services/providers/index.js`), never inventing facts the provider didn't return.
4. Store credentials in environment variables or a secrets manager.
5. Add adapter contract tests with recorded provider responses.

### PaySure Sandbox

A simulated provider for development, demos and automated tests. Enabled unless
`APP_ENV=production` (override with `ENABLE_SANDBOX_PROVIDER`). Transactions are stored with
`environment = SANDBOX`, badged in the UI, excluded from live metrics, and labelled in exports.

| Test ID | Result                                                        |
| ------- | ------------------------------------------------------------- |
| `SBX1…` | Verified (echoes your expected amount, currency and receiver) |
| `SBX2…` | Mismatch — amount 1.00 lower                                  |
| `SBX3…` | Mismatch — different receiving account                        |
| `SBX4…` | Pending                                                       |
| `SBX5…` | Failed (reversed)                                             |
| `SBX6…` | Not found                                                     |
| `SBX7…` | Provider error (timeout)                                      |

Format: `SBX` + scenario digit + 8 letters/digits, e.g. `SBX1A2B3C4D5`.

## Exports

`GET /api/verifications/export?format=csv|pdf&<history filters>` — requires
`verifications:export`, rate-limited (20 per 10 min per user), audited, capped at 5,000 rows
(CSV) / 1,000 rows (PDF). CSV cells beginning with `= + - @` are prefixed with `'` to prevent
spreadsheet formula injection. PDFs use built-in Helvetica (Latin-1); other characters are
replaced with `?`.
