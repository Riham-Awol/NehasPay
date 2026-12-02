import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { tenantDb } from "@/lib/db/tenant";
import { env } from "@/lib/env";
import { assertPermission, hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
  parseOrThrow,
} from "@/lib/errors";
import { getProviderDefinition, normalizeReference } from "@/lib/providers/catalogue";
import { enforceRateLimits } from "@/lib/security/rate-limit";
import { AMOUNT_PATTERN, normalizeAmount } from "@/lib/utils/money";
import { idSchema } from "@/lib/validation/team";
import { getQueue, QUEUE_NAMES } from "@/lib/queue/queues";
import { getOcrEngine } from "./ocr";
import { recordAudit } from "./audit.service";
import { listAvailableProviders } from "./providers";
import {
  CONFIDENCE_THRESHOLD,
  RECEIPT_FIELDS,
  REQUIRED_FIELDS,
  assessReceipt,
  effectiveFields,
  extractReceiptFields,
} from "./receipts/extract";
import { sanitizeFilename, validateReceiptFile } from "./receipts/file-validation";
import { renderPages } from "./receipts/pages";
import { scanFile } from "./receipts/scanner";
import { getStorage } from "./receipts/storage";
import { submitVerification } from "./verification.service";

/**
 * Receipt workflow:
 *   upload → validate content → malware scan → encrypted storage → render
 *   pages → OCR → extract → assess (READY / NEEDS_REVIEW) → human
 *   correction → submit to the provider via the verification engine.
 *
 * OCR is never proof of payment. A receipt has no VERIFIED state; its result
 * is the outcome of the provider-confirmed verification attempt it created.
 */

const LIMITS = {
  perUser: { limit: 30, windowSeconds: 10 * 60 },
  perBusiness: { limit: 500, windowSeconds: 60 * 60 },
};

async function addEvent(client, { businessId, receiptId, actorUserId = null, type, detail }) {
  return client.receiptEvent.create({
    data: { businessId, receiptId, actorUserId, type, detail: detail ?? undefined },
  });
}

const keyFor = (businessId, receiptId, name) => `${businessId}/${receiptId}/${name}`;

// ── Upload ─────────────────────────────────────────────────────────────────

/**
 * @param {{ buffer: Buffer, filename: string }} file
 * @returns {Promise<{ receiptId: string, status: string, reason?: string }>}
 */
export async function uploadReceipt(ctx, file, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIPTS_UPLOAD);
  await enforceRateLimits([
    { key: `receipt:user:${ctx.user.id}`, ...LIMITS.perUser },
    { key: `receipt:business:${ctx.business.id}`, ...LIMITS.perBusiness },
  ]);
  const scoped = tenantDb(ctx.business.id);
  const buffer = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.from(file.buffer ?? []);
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const base = {
    uploadedById: ctx.user.id,
    originalFilename: sanitizeFilename(file.filename),
    sizeBytes: buffer.length,
    sha256,
  };

  const reject = async ({ code, reason, mimeType = null, scan }) => {
    const receipt = await scoped.receipt.create({
      data: {
        ...base,
        status: "REJECTED",
        mimeType,
        rejectionReason: reason,
        scanEngine: scan?.engine,
        scanResult: scan?.result,
        scanDetail: scan?.detail,
      },
    });
    await addEvent(scoped, {
      businessId: ctx.business.id,
      receiptId: receipt.id,
      actorUserId: ctx.user.id,
      type: scan ? "SCAN_FAILED" : "FILE_REJECTED",
      detail: { code, reason },
    });
    await recordAudit({
      businessId: ctx.business.id,
      actorUserId: ctx.user.id,
      action: "receipt.rejected",
      entityType: "Receipt",
      entityId: receipt.id,
      metadata: { code },
      meta,
    });
    return { receiptId: receipt.id, status: "REJECTED", reason };
  };

  // 1–2. Validate by content.
  const validation = await validateReceiptFile(buffer, {
    maxBytes: env.RECEIPT_MAX_BYTES,
    maxPages: env.RECEIPT_MAX_PDF_PAGES,
    maxPixels: env.RECEIPT_MAX_PIXELS,
  });
  if (!validation.ok) return reject(validation);

  // 3. Malware scan (fails closed).
  const scan = await scanFile(buffer, {
    scanner: env.MALWARE_SCANNER,
    clamav: { host: env.CLAMAV_HOST, port: env.CLAMAV_PORT },
  });
  if (scan.result !== "CLEAN") {
    return reject({
      code: scan.result === "INFECTED" ? "MALWARE" : "SCAN_ERROR",
      reason:
        scan.result === "INFECTED"
          ? "The file was flagged by the malware scanner and was not stored."
          : "The file could not be scanned for malware right now. Please try again later.",
      mimeType: validation.mimeType,
      scan,
    });
  }

  // Render normalised pages before storing anything (also a full decode check).
  let pages;
  try {
    pages = await renderPages(buffer, validation);
  } catch (error) {
    console.error("[receipt] render failed:", error.message);
    return reject({
      code: "RENDER_FAILED",
      reason: "The file could not be opened. Try exporting the receipt again.",
    });
  }

  // 4. Store in private, encrypted storage.
  const storage = getStorage();
  const receipt = await scoped.receipt.create({
    data: {
      ...base,
      status: "PROCESSING",
      mimeType: validation.mimeType,
      pageCount: pages.length,
      scanEngine: scan.engine,
      scanResult: scan.result,
      storageDriver: storage.name,
      retentionUntil: new Date(Date.now() + env.RECEIPT_RETENTION_DAYS * 86_400_000),
    },
  });
  const originalKey = keyFor(ctx.business.id, receipt.id, "original");
  const pageKeys = pages.map((_, i) => keyFor(ctx.business.id, receipt.id, `page-${i + 1}.png`));
  try {
    await storage.put(originalKey, buffer, validation.mimeType);
    await Promise.all(pages.map((p, i) => storage.put(pageKeys[i], p, "image/png")));
  } catch (error) {
    await Promise.allSettled([originalKey, ...pageKeys].map((k) => storage.delete(k)));
    await scoped.receipt.update({
      where: { id: receipt.id },
      data: { status: "REJECTED", rejectionReason: "Storage is unavailable. Please try again." },
    });
    throw error;
  }
  await scoped.receipt.update({
    where: { id: receipt.id },
    data: { storageKey: originalKey, pageKeys },
  });
  await addEvent(scoped, {
    businessId: ctx.business.id,
    receiptId: receipt.id,
    actorUserId: ctx.user.id,
    type: "UPLOADED",
    detail: { mimeType: validation.mimeType, sizeBytes: buffer.length, pages: pages.length },
  });
  await addEvent(scoped, {
    businessId: ctx.business.id,
    receiptId: receipt.id,
    type: "SCAN_PASSED",
    detail: { engine: scan.engine },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receipt.uploaded",
    entityType: "Receipt",
    entityId: receipt.id,
    meta,
  });

  // 5–7. OCR + extraction (inline, or by the queue worker).
  if (env.RECEIPT_PROCESSING === "queue") {
    await getQueue(QUEUE_NAMES.RECEIPT_OCR).add(
      "process",
      { businessId: ctx.business.id, receiptId: receipt.id },
      { jobId: receipt.id },
    );
    return { receiptId: receipt.id, status: "PROCESSING" };
  }
  const processed = await processReceipt(ctx.business.id, receipt.id);
  return { receiptId: receipt.id, status: processed.status };
}

// ── OCR processing (also run by the worker) ────────────────────────────────

export async function processReceipt(businessId, receiptId) {
  const scoped = tenantDb(businessId);
  const receipt = await scoped.receipt.findUnique({ where: { id: receiptId } });
  if (!receipt || receipt.status !== "PROCESSING") return { status: receipt?.status ?? "MISSING" };
  if (receipt.fileDeletedAt) throw new Error("Receipt file has been purged");

  const engine = getOcrEngine();
  try {
    const storage = getStorage();
    const results = [];
    for (const key of receipt.pageKeys)
      results.push(await engine.recognize(await storage.get(key)));
    const lines = results.flatMap((r) => r.lines);
    const words = lines.flatMap((l) => l.words);
    const weight = words.reduce((n, w) => n + w.text.length, 0);
    const ocr = {
      text: results.map((r) => r.text).join("\n\n"),
      lines,
      confidence: weight ? words.reduce((n, w) => n + w.confidence * w.text.length, 0) / weight : 0,
    };
    const extracted = extractReceiptFields(ocr);
    const duplicate = await scoped.receipt.findFirst({
      where: { sha256: receipt.sha256, id: { not: receipt.id }, status: { not: "REJECTED" } },
      select: { id: true },
    });
    const assessment = assessReceipt({
      ocrConfidence: ocr.confidence,
      textLength: ocr.text.replace(/\s/g, "").length,
      fields: effectiveFields(extracted, null),
      availableProviderCodes: listAvailableProviders().map((p) => p.code),
      duplicateOf: duplicate?.id,
    });
    await scoped.receipt.update({
      where: { id: receipt.id },
      data: {
        status: assessment.status,
        ocrEngine: engine.name,
        ocrText: ocr.text.slice(0, 20_000),
        ocrConfidence: Math.round(ocr.confidence * 1000) / 1000,
        ocrCompletedAt: new Date(),
        extracted,
        reviewReasons: assessment.reasons,
      },
    });
    await addEvent(scoped, {
      businessId,
      receiptId,
      type: "OCR_COMPLETED",
      detail: {
        engine: engine.name,
        confidence: Math.round(ocr.confidence * 100),
        status: assessment.status,
        duplicateOf: duplicate?.id ?? null,
      },
    });
    return { status: assessment.status };
  } catch (error) {
    console.error("[receipt] OCR failed:", error.message);
    const reasons = ["Text recognition failed — enter the details manually."];
    await scoped.receipt.update({
      where: { id: receipt.id },
      data: { status: "NEEDS_REVIEW", ocrEngine: engine.name, reviewReasons: reasons },
    });
    await addEvent(scoped, {
      businessId,
      receiptId,
      type: "OCR_FAILED",
      detail: { error: error.message.slice(0, 200) },
    });
    return { status: "NEEDS_REVIEW" };
  }
}

// ── Reads ──────────────────────────────────────────────────────────────────

export const RECEIPT_STATUSES = [
  "PROCESSING",
  "NEEDS_REVIEW",
  "READY",
  "SUBMITTED",
  "DISMISSED",
  "REJECTED",
];

export async function listReceipts(ctx, { status, page = 1, pageSize = 20 } = {}) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const scoped = tenantDb(ctx.business.id);
  const where = RECEIPT_STATUSES.includes(status) ? { status } : {};
  const [total, items, counts] = await Promise.all([
    scoped.receipt.count({ where }),
    scoped.receipt.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (Math.max(1, page) - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        status: true,
        originalFilename: true,
        mimeType: true,
        sizeBytes: true,
        ocrConfidence: true,
        extracted: true,
        corrections: true,
        reviewReasons: true,
        rejectionReason: true,
        fileDeletedAt: true,
        createdAt: true,
        uploadedBy: { select: { name: true } },
        attempt: { select: { outcome: true } },
        transaction: { select: { id: true, status: true } },
      },
    }),
    scoped.receipt.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return {
    items,
    total,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
  };
}

export async function getReceipt(ctx, receiptId) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const id = parseOrThrow(idSchema, receiptId);
  const receipt = await tenantDb(ctx.business.id).receipt.findUnique({
    where: { id },
    include: {
      uploadedBy: { select: { name: true } },
      attempt: true,
      transaction: {
        select: {
          id: true,
          status: true,
          reviewState: true,
          transactionReference: true,
          environment: true,
        },
      },
      events: { orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } } },
    },
  });
  if (!receipt) throw new NotFoundError("Receipt not found.");
  return receipt;
}

/** Returns a stored page image for preview (tenant + permission checked). */
export async function getReceiptPageImage(ctx, receiptId, pageNumber) {
  const receipt = await getReceipt(ctx, receiptId);
  if (receipt.fileDeletedAt)
    throw new AppError("This receipt's file was deleted after the retention period.", {
      code: "FILE_PURGED",
      status: 410,
    });
  const key = receipt.pageKeys[pageNumber - 1];
  if (!key) throw new NotFoundError("Page not found.");
  return getStorage().get(key);
}

// ── Corrections ────────────────────────────────────────────────────────────

const correctionSchema = z
  .object({
    providerCode: z.string().trim().max(40).optional(),
    transactionReference: z.string().trim().max(64).optional(),
    amount: z.string().trim().max(20).optional(),
    currency: z.string().trim().max(3).optional(),
    date: z.string().trim().max(10).optional(),
    time: z.string().trim().max(8).optional(),
    sender: z.string().trim().max(120).optional(),
    receiver: z.string().trim().max(120).optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const issue = (path, message) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (d.providerCode && !getProviderDefinition(d.providerCode))
      issue("providerCode", "Select a provider");
    if (d.amount && !AMOUNT_PATTERN.test(d.amount.replace(/,/g, "")))
      issue("amount", "Enter an amount like 1500.00");
    if (d.currency && !/^[A-Z]{3}$/.test(d.currency))
      issue("currency", "Use a 3-letter currency code");
    if (d.date && !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) issue("date", "Use YYYY-MM-DD");
    if (d.time && !/^\d{2}:\d{2}(:\d{2})?$/.test(d.time)) issue("time", "Use HH:MM");
  });

/**
 * Saves human corrections of OCR fields. Each changed field is logged as an
 * event with its previous value. Corrections never verify anything — they
 * only change what will be sent to the provider.
 */
export async function correctReceiptFields(ctx, receiptId, input, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIPTS_UPLOAD);
  const receipt = await getReceipt(ctx, receiptId);
  if (!["NEEDS_REVIEW", "READY"].includes(receipt.status)) {
    throw new AppError("Only receipts awaiting submission can be corrected.", {
      code: "RECEIPT_LOCKED",
      status: 409,
    });
  }
  const data = parseOrThrow(correctionSchema, input);
  const current = effectiveFields(receipt.extracted, receipt.corrections);
  const corrections = { ...(receipt.corrections ?? {}) };
  const changes = [];
  for (const key of RECEIPT_FIELDS) {
    if (data[key] === undefined) continue;
    let value = data[key] || null;
    if (value && key === "amount") value = normalizeAmount(value.replace(/,/g, ""));
    if (value && key === "transactionReference")
      value = normalizeReference(
        getProviderDefinition(data.providerCode ?? current.providerCode?.value),
        value,
      );
    // Record a change, or a person confirming a low-confidence OCR value as-is.
    const same = (current[key]?.value ?? null) === value;
    if (
      same &&
      (value === null ||
        current[key]?.source === "corrected" ||
        current[key]?.confidence >= CONFIDENCE_THRESHOLD)
    )
      continue;
    corrections[key] = {
      value,
      previous: current[key]?.value ?? null,
      by: ctx.user.id,
      at: new Date().toISOString(),
    };
    changes.push({ field: key, from: current[key]?.value ?? null, to: value });
  }
  if (changes.length === 0) return { status: receipt.status, changes: 0 };

  const fields = effectiveFields(receipt.extracted, corrections);
  const duplicate = receipt.reviewReasons.some((r) => r.startsWith("An identical file"));
  const assessment = assessReceipt({
    ocrConfidence: receipt.ocrConfidence ?? 0,
    textLength: (receipt.ocrText ?? "").replace(/\s/g, "").length,
    fields,
    availableProviderCodes: listAvailableProviders().map((p) => p.code),
    duplicateOf: duplicate ? "previous" : null,
  });
  const scoped = tenantDb(ctx.business.id);
  await scoped.$transaction(async (tx) => {
    await tx.receipt.update({
      where: { id: receipt.id },
      data: { corrections, status: assessment.status, reviewReasons: assessment.reasons },
    });
    for (const change of changes) {
      await addEvent(tx, {
        businessId: ctx.business.id,
        receiptId: receipt.id,
        actorUserId: ctx.user.id,
        type: "FIELD_CORRECTED",
        detail: change,
      });
    }
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receipt.corrected",
    entityType: "Receipt",
    entityId: receipt.id,
    metadata: { fields: changes.map((c) => c.field) },
    meta,
  });
  return { status: assessment.status, changes: changes.length };
}

// ── Submission to the provider ─────────────────────────────────────────────

const submitSchema = z.object({
  expectedAmount: z
    .string({ required_error: "Enter the order amount" })
    .trim()
    .min(1, "Enter the order amount"),
  receivingAccountId: z
    .string({ required_error: "Select the receiving account" })
    .min(1, "Select the receiving account"),
  externalOrderId: z
    .string({ required_error: "Enter your order ID" })
    .trim()
    .min(1, "Enter your order ID"),
  customerReference: z.string().trim().max(120).optional(),
});

/**
 * Sends the receipt's (corrected) details to the authorised provider adapter
 * through the verification engine. The provider's answer — not the receipt —
 * decides the outcome.
 */
export async function submitReceipt(ctx, receiptId, input, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIPTS_UPLOAD);
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE);
  const receipt = await getReceipt(ctx, receiptId);
  if (receipt.status === "NEEDS_REVIEW" && !hasPermission(ctx, PERMISSIONS.VERIFICATIONS_REVIEW)) {
    throw new ForbiddenError(
      "This receipt needs review. Correct the highlighted fields, or ask a reviewer to submit it.",
      "RECEIPT_NEEDS_REVIEW",
    );
  }
  if (!["READY", "NEEDS_REVIEW"].includes(receipt.status)) {
    throw new AppError("This receipt can't be submitted in its current state.", {
      code: "RECEIPT_LOCKED",
      status: 409,
    });
  }
  const data = parseOrThrow(submitSchema, input);
  const fields = effectiveFields(receipt.extracted, receipt.corrections);
  const missing = REQUIRED_FIELDS.filter((k) => !fields[k]?.value);
  if (missing.length) {
    throw new ValidationError(
      Object.fromEntries(missing.map((k) => [k, ["Required — correct this field first"]])),
      "Complete the receipt details first.",
    );
  }

  // Delegates to the Phase 4 engine: provider validation, duplicate
  // prevention, immutable attempt, provider-only VERIFIED.
  const result = await submitVerification(
    ctx,
    {
      providerCode: fields.providerCode.value,
      transactionReference: fields.transactionReference.value,
      expectedAmount: data.expectedAmount,
      currency: fields.currency.value,
      receivingAccountId: data.receivingAccountId,
      externalOrderId: data.externalOrderId,
      customerReference: data.customerReference ?? fields.sender?.value ?? undefined,
    },
    meta,
    { source: "RECEIPT" },
  );

  const scoped = tenantDb(ctx.business.id);
  const { count } = await scoped.receipt.updateMany({
    where: { id: receipt.id, status: { in: ["READY", "NEEDS_REVIEW"] } },
    data: {
      status: "SUBMITTED",
      transactionId: result.transactionId,
      attemptId: result.attemptId,
      submittedAt: new Date(),
    },
  });
  if (count !== 1)
    throw new AppError("This receipt was just submitted by someone else.", {
      code: "CONFLICT",
      status: 409,
    });
  await addEvent(scoped, {
    businessId: ctx.business.id,
    receiptId: receipt.id,
    actorUserId: ctx.user.id,
    type: "SUBMITTED",
    detail: { outcome: result.outcome, transactionId: result.transactionId },
  });
  return result;
}

// ── Review queue actions ───────────────────────────────────────────────────

export async function dismissReceipt(ctx, receiptId, reason, meta) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_REVIEW);
  const note = parseOrThrow(z.string().trim().min(3, "Give a reason").max(500), reason);
  const receipt = await getReceipt(ctx, receiptId);
  const scoped = tenantDb(ctx.business.id);
  const { count } = await scoped.receipt.updateMany({
    where: { id: receipt.id, status: { in: ["NEEDS_REVIEW", "READY"] } },
    data: { status: "DISMISSED", dismissedReason: note },
  });
  if (count !== 1)
    throw new AppError("Only receipts awaiting submission can be dismissed.", {
      code: "RECEIPT_LOCKED",
      status: 409,
    });
  await addEvent(scoped, {
    businessId: ctx.business.id,
    receiptId: receipt.id,
    actorUserId: ctx.user.id,
    type: "DISMISSED",
    detail: { reason: note },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receipt.dismissed",
    entityType: "Receipt",
    entityId: receipt.id,
    meta,
  });
}

export async function reprocessReceipt(ctx, receiptId, meta) {
  assertPermission(ctx, PERMISSIONS.RECEIPTS_UPLOAD);
  const receipt = await getReceipt(ctx, receiptId);
  if (!["NEEDS_REVIEW", "READY"].includes(receipt.status) || receipt.fileDeletedAt) {
    throw new AppError("This receipt can't be re-processed.", {
      code: "RECEIPT_LOCKED",
      status: 409,
    });
  }
  const scoped = tenantDb(ctx.business.id);
  await scoped.receipt.update({ where: { id: receipt.id }, data: { status: "PROCESSING" } });
  await addEvent(scoped, {
    businessId: ctx.business.id,
    receiptId: receipt.id,
    actorUserId: ctx.user.id,
    type: "REPROCESSED",
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "receipt.reprocessed",
    entityType: "Receipt",
    entityId: receipt.id,
    meta,
  });
  return processReceipt(ctx.business.id, receipt.id);
}

// ── Retention ──────────────────────────────────────────────────────────────

/**
 * Deletes stored files and raw OCR text of receipts past their retention date
 * (all businesses — run by the worker / CLI, not by users). Extracted fields,
 * corrections and the event history are kept as the business record.
 */
export async function purgeExpiredReceiptFiles({ now = new Date(), batchSize = 200 } = {}) {
  const storage = getStorage();
  const expired = await db.receipt.findMany({
    where: { retentionUntil: { lte: now }, fileDeletedAt: null, storageKey: { not: null } },
    select: { id: true, businessId: true, storageKey: true, pageKeys: true },
    take: batchSize,
  });
  let purged = 0;
  for (const r of expired) {
    try {
      await Promise.all([r.storageKey, ...r.pageKeys].map((k) => storage.delete(k)));
      const scoped = tenantDb(r.businessId);
      await scoped.receipt.update({
        where: { id: r.id },
        data: { fileDeletedAt: now, storageKey: null, pageKeys: [], ocrText: null },
      });
      await addEvent(scoped, {
        businessId: r.businessId,
        receiptId: r.id,
        type: "FILE_PURGED",
        detail: { reason: "retention period ended" },
      });
      purged++;
    } catch (error) {
      console.error(`[receipt] purge failed for ${r.id}:`, error.message);
    }
  }
  return { purged, scanned: expired.length };
}
