# Receipt processing

How an uploaded receipt becomes a provider-verified (or not) payment.

> **OCR is not proof of payment.** It only reads what an image says. Receipts can be edited,
> forged or reused. PaySure uses OCR solely to _prefill_ a verification request; the
> provider's answer decides the outcome.

## Workflow

| #   | Step                                                                                                                                               | Where                                  | Failure →                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------ |
| 1   | Upload (multipart, same-origin, session)                                                                                                           | `POST /api/receipts`                   | 401 / 403 / 413          |
| 2   | Validate **content** (magic bytes; extension and declared MIME ignored), size, PDF pages, image pixels, PDF active content, encryption, corruption | `services/receipts/file-validation.js` | `REJECTED` (not stored)  |
| 3   | Malware scan — built-in (EICAR) always; ClamAV `clamd` INSTREAM when `MALWARE_SCANNER=clamav`; errors fail closed                                  | `services/receipts/scanner.js`         | `REJECTED` (not stored)  |
| —   | Render pages: images re-encoded (EXIF/GPS stripped, orientation applied), PDFs rasterised with `pdftoppm`                                          | `services/receipts/pages.js`           | `REJECTED`               |
| 4   | Store original + page PNGs in private storage (AES-256-GCM on disk, or S3 with SSE)                                                                | `services/receipts/storage.js`         | upload error             |
| 5   | OCR every page (Tesseract or Google Cloud Vision)                                                                                                  | `services/ocr/`                        | `NEEDS_REVIEW`           |
| 6   | Extract provider, transaction ID, amount, currency, date, time, sender, receiver — each with a confidence                                          | `services/receipts/extract.js`         | missing → `NEEDS_REVIEW` |
| 7   | Normalise the transaction reference with the provider's rules                                                                                      | `normalizeReference`                   | —                        |
| 8   | Display fields, OCR confidence (separately), preview                                                                                               | `/dashboard/receipts/[id]`             | —                        |
| 9   | Correct uncertain fields (each change logged with the previous value)                                                                              | `correctReceiptFields`                 | —                        |
| 10  | Submit to the provider adapter through the Phase 4 verification engine (`source = RECEIPT`)                                                        | `submitReceipt` → `submitVerification` | provider outcome         |
| 11  | Show the provider's result (verified / mismatch / not found / pending / duplicate …)                                                               | receipt + transaction pages            | —                        |

Steps 5–7 run inline by default, or on the BullMQ worker with `RECEIPT_PROCESSING=queue`
(`npm run worker`).

## Statuses

| Status         | Meaning                                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REJECTED`     | Failed validation or malware scan. File never stored; reason recorded.                                                                                          |
| `PROCESSING`   | Stored; OCR running.                                                                                                                                            |
| `NEEDS_REVIEW` | Unreadable, a required field missing or uncertain, provider not verifiable yet, identical file uploaded before, or OCR failed. Appears in the **review queue**. |
| `READY`        | All required fields read confidently (or confirmed by a person). Awaiting submission.                                                                           |
| `SUBMITTED`    | Sent to the provider; linked to a transaction and an immutable attempt.                                                                                         |
| `DISMISSED`    | Closed by a reviewer with a reason.                                                                                                                             |

**There is no `VERIFIED` receipt status.** A receipt shows "Payment verified by the provider"
only when its linked verification attempt has outcome `VERIFIED`. That attempt is protected by
the Phase 4 database triggers. A receipt whose payment was already verified gets a `DUPLICATE`
attempt — the receipt-reuse signal.

## Confidence

- **OCR confidence** (per field and overall) measures how sure the engine is that it _read_
  the characters. It is shown as a neutral meter, separate from verification badges, and is
  never changed by PaySure.
- Field confidence = OCR word confidence × parse certainty (labelled vs. guessed, valid vs.
  invalid format, unambiguous vs. ambiguous date).
- Thresholds: 80% for most fields; 60% for a transaction ID that exactly matches the provider's
  strict format. A misread ID can only make the provider answer `NOT_FOUND`, never a false
  `VERIFIED`. Tesseract under-reports confidence on random codes (see the test report).
- Characters are never silently "fixed". Values that fail the provider format are flagged.
- Dates like `03/04/2026` are read day-first (East African convention) at reduced
  confidence. Years far from today are flagged as possible Ethiopian-calendar dates.
- Saving the correction form confirms all values shown, and each change is logged.

## Who can do what

| Action                                                         | Permission                                 |
| -------------------------------------------------------------- | ------------------------------------------ |
| View receipts, previews, history                               | `verifications:read`                       |
| Upload, correct, re-run OCR                                    | `receipts:upload`                          |
| Submit a `READY` receipt                                       | `receipts:upload` + `verifications:create` |
| Submit a `NEEDS_REVIEW` receipt, dismiss, see the review queue | + `verifications:review`                   |

## Retention

- `retention_until = upload + RECEIPT_RETENTION_DAYS` (default 30).
- `purgeExpiredReceiptFiles()` deletes the original, page images and raw OCR text. It runs
  hourly in the worker, or via `npm run receipts:purge` (e.g. from cron). Extracted fields,
  corrections, the event history and the verification record are kept.
- After purge the preview endpoint returns **410 Gone** and the page says so.
- Rejected files are never stored.

## Configuration and operations

| Variable                                                             | Default                           | Notes                                                       |
| -------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------- |
| `STORAGE_DRIVER`                                                     | `local`                           | `s3` for multi-server deployments                           |
| `STORAGE_LOCAL_DIR`                                                  | `.storage`                        | outside `/public`; never served statically                  |
| `STORAGE_ENCRYPTION_KEY`                                             | derived from `AUTH_SECRET` in dev | **required** (32 bytes base64) in staging/production        |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`       | —                                 | bucket must block public access; objects use SSE-AES256     |
| `MALWARE_SCANNER`                                                    | `builtin`                         | **must be `clamav`** in staging/production                  |
| `CLAMAV_HOST`, `CLAMAV_PORT`                                         | `127.0.0.1:3310`                  | run `freshclam` to keep signatures current                  |
| `OCR_ENGINE`                                                         | `tesseract`                       | or `google-vision` (+ `GOOGLE_VISION_API_KEY`)              |
| `TESSERACT_PATH`, `PDFTOPPM_PATH`                                    | on `PATH`                         | `apt install tesseract-ocr tesseract-ocr-eng poppler-utils` |
| `RECEIPT_MAX_BYTES` / `RECEIPT_MAX_PDF_PAGES` / `RECEIPT_MAX_PIXELS` | 10 MB / 3 / 40 MP                 |                                                             |
| `RECEIPT_RETENTION_DAYS`                                             | 30                                |                                                             |
| `RECEIPT_PROCESSING`                                                 | `inline`                          | `queue` needs `REDIS_URL` and `npm run worker`              |

System packages for a server image:

```bash
apt-get install -y tesseract-ocr tesseract-ocr-eng poppler-utils clamav-daemon clamav-freshclam
```

**Privacy note:** with `OCR_ENGINE=google-vision`, receipt images (which may contain names
and phone numbers) are sent to Google. Cover this in your privacy notice and data-processing
agreement, or keep OCR local with Tesseract.

### Adding an OCR engine

Implement `recognize(pngBuffer) → { text, lines: [{ text, words: [{ text, confidence }] }], confidence }`
with confidence in 0..1, register it in `services/ocr/index.js`, add an `OCR_ENGINE` value,
and add a parsing test with a recorded response (see the Google Vision test).
