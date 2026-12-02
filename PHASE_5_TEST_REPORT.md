# Phase 5 — Test report

_Date: 2026-12-02 · Environment: Linux, Node 22.23, PostgreSQL 16.15, Redis 7, Tesseract 5.3.4,
Poppler 24.02 (`pdftoppm`), ClamAV 1.5.4 (`clamd`), Next.js 15.5.29 production build, Chromium_

## Verdict

Receipt upload, validation, scanning, encrypted storage, OCR, extraction, correction, review
and provider verification all work end-to-end with **real** tools: real Tesseract OCR on
generated PDF/PNG/JPEG receipts, real `pdftoppm`, a real `clamd` daemon, real Redis/BullMQ.
A receipt is never verified by OCR. Its result is always the provider-confirmed attempt
from the Phase 4 engine.

| Suite                                                             | Result                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Integration (Vitest, real PostgreSQL)                             | ✅ **145 / 145** (37 new in `receipts.test.js`; all Phase 2–4 tests pass) |
| Receipts E2E (`tests/e2e/receipts.cjs`, clamd scanner)            | ✅ **24 / 24** — 3 consecutive green runs                                 |
| Verification E2E (regression)                                     | ✅ 30 / 30                                                                |
| Auth / tenancy E2E (regression)                                   | ✅ 35 / 35                                                                |
| Lint / format / env validation / production build / worker bundle | ✅                                                                        |

Reproduce (needs `tesseract`, `pdftoppm`; `clamd` on :3310 and Redis on :6379 enable the
ClamAV and BullMQ tests, which are skipped otherwise):

```bash
npm test
```

```bash
npm run build && npm run test:e2e
```

### Environment limitations

- **ClamAV signatures:** `freshclam` could not reach `database.clamav.net` from this
  environment. `clamd` was started with a locally written EICAR body signature, which
  exercises the real INSTREAM protocol, detection and clean paths. Production must run
  `freshclam` for the full signature set.
- **Google Cloud Vision:** no credentials or network access. The engine is tested against the
  documented request and response formats with a mocked HTTP layer.
- **S3:** implemented (SSE-AES256, private keys) but not run against a live bucket; the local
  encrypted driver was used.

## OCR accuracy benchmark (informs the design)

Generated receipts, 200 dpi rasterisation, Tesseract `--psm 4`, random 12-character IDs:

| Font                     | IDs read exactly | Mean word confidence for IDs   |
| ------------------------ | ---------------- | ------------------------------ |
| Helvetica (proportional) | 7 / 25           | — (mostly `1` read as `l`/`L`) |
| Courier (monospace)      | 25 / 25          | ~72%                           |
| Courier at 300 dpi       | 16–19 / 20       | ~60%                           |

Findings and decisions:

1. Misreads in proportional fonts are **caught**. The reference fails the provider's format
   rule, its confidence is lowered, and the receipt goes to `NEEDS_REVIEW`. Characters are
   never silently "corrected".
2. Tesseract's confidence is poorly calibrated for random codes: IDs read 100% correctly still
   scored about 72%. Displayed confidence is left untouched. For the READY decision only, a
   format-valid ID needs ≥ 60% (other fields ≥ 80%). A misread ID can only make the provider
   answer `NOT_FOUND`.
3. 200 dpi beat 300 dpi for this layout, so it stays the default.
4. Test fixtures use monospace receipts. `readableRef()` picks IDs the local engine reads
   reliably, so workflow tests are deterministic. OCR accuracy itself is measured above.

## Defects found and fixed during development

| #   | Finding                                                                                       | Fix                                                                               |
| --- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | A structurally broken PDF (`%PDF-` + garbage) crashed validation instead of being rejected.   | All PDF structure inspection wrapped; returns `PDF_INVALID`.                      |
| 2   | Uncertain-but-present fields were styled as errors (red, `aria-invalid`).                     | Amber highlight with an accessible "please check" hint; red only for real errors. |
| 3   | E2E server ignored storage/scanner overrides, so test files landed in the dev storage folder. | Harness fixed; stray files removed (the dev database had no receipts).            |
| 4   | Lint scanned the generated worker bundle.                                                     | `dist/` ignored.                                                                  |

## 1. Upload validation (content, not extension)

| Check                                                                         | Layer            | Result |
| ----------------------------------------------------------------------------- | ---------------- | ------ |
| Real PDF / PNG / JPEG accepted; type reported from content                    | Integration      | ✅     |
| Text, HTML, SVG, GIF rejected regardless of filename (e.g. `fake.jpg`)        | Integration, E2E | ✅     |
| Size limit (also 413 from `Content-Length` before parsing), empty file        | Integration, E2E | ✅     |
| PDF page limit (4 pages > 3)                                                  | Integration      | ✅     |
| Decompression bomb (9000×9000 PNG < 2 MB) rejected by pixel limit             | Integration      | ✅     |
| Truncated image rejected (full decode)                                        | Integration      | ✅     |
| PDF with JavaScript action, embedded file, encryption, or corruption rejected | Integration, E2E | ✅     |
| Filenames sanitised for display (`../../evil.png` → `evil.png`)               | Integration      | ✅     |
| Rejected uploads recorded with reason, **never stored**                       | Integration, E2E | ✅     |

## 2. Malware scanning

| Check                                                                                                               | Result |
| ------------------------------------------------------------------------------------------------------------------- | ------ |
| Built-in scanner flags EICAR appended to an otherwise valid PDF                                                     | ✅     |
| Real `clamd` (INSTREAM): EICAR → INFECTED with signature name; clean → CLEAN                                        | ✅     |
| `clamd` unreachable → ERROR → upload refused (fail closed)                                                          | ✅     |
| E2E with `MALWARE_SCANNER=clamav`: every accepted upload scanned by `builtin+clamav`; EICAR rejected and not stored | ✅     |

## 3. Storage

| Check                                                                                                                        | Result |
| ---------------------------------------------------------------------------------------------------------------------------- | ------ |
| Files on disk are AES-256-GCM ciphertext (`PSE1` header; no `%PDF`/PII bytes)                                                | ✅     |
| Ciphertext bound to its key (swap → fails) and tamper-evident                                                                | ✅     |
| Path-traversal / malformed keys refused                                                                                      | ✅     |
| Stored page images carry no EXIF (camera metadata and "GPS" marker from the upload removed)                                  | ✅     |
| Preview endpoint: 200 PNG with `nosniff`, `CSP: sandbox`, `no-store`; 401 signed-out; 404 for other businesses and bad pages | ✅     |

## 4. OCR, extraction and review triggers

| Check                                                                                                                       | Result |
| --------------------------------------------------------------------------------------------------------------------------- | ------ |
| Real OCR of PDF, PNG and JPEG receipts extracts provider, ID, amount, currency, date, time, sender, receiver                | ✅     |
| Per-field and overall OCR confidence stored and displayed separately from verification                                      | ✅     |
| Fee/charge lines ignored for the amount; Birr/Br → ETB                                                                      | ✅     |
| Ambiguous `DD/MM` dates and Ethiopian-calendar-like years get reduced confidence + note                                     | ✅     |
| Unlabelled values and format-invalid IDs get reduced confidence; nothing auto-corrected                                     | ✅     |
| Blank/unreadable image → `NEEDS_REVIEW` ("unreadable")                                                                      | ✅     |
| Missing/uncertain required fields, pending (unauthorised) providers, identical file re-upload → `NEEDS_REVIEW` with reasons | ✅     |
| Tesseract TSV parsing; Google Cloud Vision request + response parsing; Vision HTTP errors surface                           | ✅     |
| Re-run OCR on the stored file                                                                                               | ✅     |

## 5. Correction and provider verification

| Check                                                                                                               | Result |
| ------------------------------------------------------------------------------------------------------------------- | ------ |
| No `VERIFIED` value exists in the receipt status enum                                                               | ✅     |
| Before submission nothing is sent to the provider and no transaction exists                                         | ✅     |
| Submission creates a `RECEIPT`-source attempt via the verification engine; receipt → `SUBMITTED`                    | ✅     |
| Provider verdicts shown: VERIFIED, MISMATCH (receipt 1,500 vs order 2,000), PROVIDER_ERROR                          | ✅     |
| **Receipt reuse:** second receipt (JPEG photo) for an already verified payment → `DUPLICATE`                        | ✅     |
| Corrections normalised (`1,500` → `1500.00`, lower-case ID → provider format), logged with previous value and actor | ✅     |
| Confirming a low-confidence value unchanged counts as a correction; confident unchanged values are not logged       | ✅     |
| Invalid corrections and unknown fields (e.g. `status`) rejected                                                     | ✅     |
| Submitted / dismissed receipts are locked                                                                           | ✅     |

## 6. Review queue, permissions, isolation, audit

| Check                                                                                           | Result |
| ----------------------------------------------------------------------------------------------- | ------ |
| Review queue lists `NEEDS_REVIEW` receipts with reasons; empty state when clear                 | ✅     |
| Verifier can't submit a `NEEDS_REVIEW` receipt (UI disabled + server 403); Finance Manager can  | ✅     |
| Dismiss requires `verifications:review` and a reason; verifier has no queue access              | ✅     |
| Viewer can read but not upload                                                                  | ✅     |
| Another business: receipt page 404, preview 404, list empty; correct/submit/dismiss → NOT_FOUND | ✅     |
| `receipt_events` UPDATE/DELETE blocked by DB trigger                                            | ✅     |
| Upload endpoint: 401 without session, 403 without/with foreign `Origin`, 201 same-origin        | ✅     |

## 7. Retention

| Check                                                                                                          | Result |
| -------------------------------------------------------------------------------------------------------------- | ------ |
| Expired receipt: original + page files deleted, `ocr_text` cleared, `FILE_PURGED` event, extracted fields kept | ✅     |
| Preview returns **410 Gone**; page explains the file was deleted                                               | ✅     |
| Non-expired receipts untouched; purge is idempotent                                                            | ✅     |
| Purge via the bundled worker CLI (`node dist/worker.mjs purge`) against the E2E database                       | ✅     |

## 8. Background worker

| Check                                                             | Result |
| ----------------------------------------------------------------- | ------ |
| Real BullMQ worker on Redis processes a queued receipt to `READY` | ✅     |
| Purge job runs through the queue                                  | ✅     |
| Malformed job payload rejected                                    | ✅     |
| `processReceipt` is idempotent and tenant-scoped                  | ✅     |

## 9. Mobile

iPhone 13 emulation: "Take photo" (`capture="environment"`) offered; upload, receipt detail
and history render without horizontal overflow; no uncaught browser errors.

## Not covered / follow-ups

- Live Google Cloud Vision, live S3 and full ClamAV signature set (environment limits above).
- Real-world receipt corpus (bank / mobile-money screenshots) to tune extraction and measure accuracy.
- Amharic OCR and Ethiopian-calendar date conversion.
- Sandboxing `pdftoppm`/OCR workers (separate container, seccomp) in production.
- Load testing of concurrent uploads.
- Dependency advisories needing major upgrades (Zod 4, Prisma 7, Next.js 16) remain; the new
  dependencies (`sharp`, `@aws-sdk/client-s3`, `esbuild`) added none to the production audit.
