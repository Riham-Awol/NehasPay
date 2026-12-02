/**
 * Phase 5 — receipt upload, validation, malware scanning, encrypted storage,
 * real OCR (Tesseract + pdftoppm), extraction, correction, provider
 * verification, review queue, retention, RBAC and tenant isolation.
 */
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { ReceiptStatus } from "@prisma/client";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { listReceivingAccounts } from "@/services/business.service";
import { parseVisionResponse, createGoogleVisionEngine } from "@/services/ocr/google-vision.engine";
import { parseTesseractTsv } from "@/services/ocr/tesseract.engine";
import {
  correctReceiptFields,
  dismissReceipt,
  getReceipt,
  getReceiptPageImage,
  listReceipts,
  processReceipt,
  purgeExpiredReceiptFiles,
  reprocessReceipt,
  submitReceipt,
  uploadReceipt,
} from "@/services/receipt.service";
import { assessReceipt, effectiveFields, extractReceiptFields } from "@/services/receipts/extract";
import { sanitizeFilename, validateReceiptFile } from "@/services/receipts/file-validation";
import { clamdScan, scanFile } from "@/services/receipts/scanner";
import { decrypt, encrypt, getStorage } from "@/services/receipts/storage";
import * as fx from "../fixtures/receipts";
import { addMember, createOwner, meta } from "../helpers";

const LIMITS = { maxBytes: 10_000_000, maxPages: 3, maxPixels: 40_000_000 };
const STORAGE_DIR = path.resolve(".storage-test");

let owner, accountId, verifier, viewer, finance, other;

beforeAll(async () => {
  owner = await createOwner({ label: "rcpt", businessName: "Receipt Shop" });
  [{ id: accountId }] = await listReceivingAccounts(owner.ctx);
  verifier = await addMember(owner.ctx, "VERIFIER");
  viewer = await addMember(owner.ctx, "VIEWER");
  finance = await addMember(owner.ctx, "FINANCE_MANAGER");
  other = await createOwner({ label: "rcpt-other", businessName: "Other Receipts" });
});

const upload = (ctx, buffer, filename = "receipt.pdf") =>
  uploadReceipt(ctx, { buffer, filename }, meta);
const submitInput = (o = {}) => ({
  expectedAmount: "1500.00",
  receivingAccountId: accountId,
  externalOrderId: `R-${Date.now()}`,
  ...o,
});

// ── File validation ────────────────────────────────────────────────────────

describe("file validation (content, not extension)", () => {
  it("accepts real PDF, PNG and JPEG receipts and reports the detected type", async () => {
    const lines = fx.receiptLines({ reference: fx.sandboxRef() });
    const pdf = await fx.makeReceiptPdf(lines);
    expect(await validateReceiptFile(pdf, LIMITS)).toMatchObject({
      ok: true,
      mimeType: "application/pdf",
      pageCount: 1,
    });
    expect(await validateReceiptFile(await fx.receiptPng(lines), LIMITS)).toMatchObject({
      ok: true,
      mimeType: "image/png",
    });
    expect(await validateReceiptFile(await fx.receiptJpegWithExif(lines), LIMITS)).toMatchObject({
      ok: true,
      mimeType: "image/jpeg",
    });
  });

  it("ignores extensions: text, HTML, SVG and GIF are rejected whatever they are called", async () => {
    for (const body of [
      "just text",
      "<html><script>alert(1)</script></html>",
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      "GIF89a\x01\x00\x01\x00",
    ]) {
      expect(await validateReceiptFile(Buffer.from(body), LIMITS)).toMatchObject({
        ok: false,
        code: "UNSUPPORTED_TYPE",
      });
    }
  });

  it("enforces size and page limits", async () => {
    const pdf = await fx.makeReceiptPdf(fx.receiptLines({ reference: fx.sandboxRef() }), {
      pages: 4,
    });
    expect(await validateReceiptFile(pdf, LIMITS)).toMatchObject({
      ok: false,
      code: "TOO_MANY_PAGES",
    });
    expect(await validateReceiptFile(pdf, { ...LIMITS, maxBytes: 1000 })).toMatchObject({
      ok: false,
      code: "TOO_LARGE",
    });
    expect(await validateReceiptFile(Buffer.alloc(0), LIMITS)).toMatchObject({
      ok: false,
      code: "EMPTY",
    });
  });

  it("rejects decompression bombs and corrupt images", async () => {
    const bomb = await sharp({
      create: { width: 9000, height: 9000, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    expect(bomb.length).toBeLessThan(2_000_000);
    expect(await validateReceiptFile(bomb, LIMITS)).toMatchObject({
      ok: false,
      code: "IMAGE_TOO_LARGE",
    });
    const png = await fx.blankPng();
    expect(await validateReceiptFile(png.subarray(0, 200), LIMITS)).toMatchObject({
      ok: false,
      code: "IMAGE_INVALID",
    });
  });

  it("rejects PDFs with JavaScript, attachments, encryption or corruption", async () => {
    const lines = fx.receiptLines({ reference: fx.sandboxRef() });
    expect(await validateReceiptFile(await fx.pdfWithJavaScript(lines), LIMITS)).toMatchObject({
      ok: false,
      code: "PDF_ACTIVE_CONTENT",
    });
    expect(await validateReceiptFile(await fx.pdfWithAttachment(lines), LIMITS)).toMatchObject({
      ok: false,
      code: "PDF_ACTIVE_CONTENT",
    });
    expect(await validateReceiptFile(await fx.encryptedPdf(lines), LIMITS)).toMatchObject({
      ok: false,
      code: "PDF_ENCRYPTED",
    });
    expect(await validateReceiptFile(Buffer.from("%PDF-1.7\ngarbage"), LIMITS)).toMatchObject({
      ok: false,
      code: "PDF_INVALID",
    });
  });

  it("sanitises display filenames", () => {
    expect(sanitizeFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFilename('rec<script>"ipt.pdf')).toBe("rec_script_ipt.pdf");
    expect(sanitizeFilename("")).toBe("receipt");
  });
});

// ── Malware scanning ───────────────────────────────────────────────────────

const clamdAvailable = await new Promise((resolve) => {
  const s = net.connect({ host: "127.0.0.1", port: 3310 }, () => {
    s.end("zPING\0");
    resolve(true);
  });
  s.on("error", () => resolve(false));
  s.setTimeout(500, () => resolve(false));
});

describe("malware scanning", () => {
  it("built-in scanner flags the EICAR test signature inside an otherwise valid PDF", async () => {
    const pdf = await fx.pdfWithEicar(fx.receiptLines({ reference: fx.sandboxRef() }));
    expect((await validateReceiptFile(pdf, LIMITS)).ok).toBe(true);
    expect(await scanFile(pdf, { scanner: "builtin" })).toMatchObject({
      engine: "builtin",
      result: "INFECTED",
    });
  });

  it("clamav driver fails closed when clamd is unreachable", async () => {
    expect(
      await clamdScan(Buffer.from("x"), { host: "127.0.0.1", port: 1, timeoutMs: 2000 }),
    ).toMatchObject({ result: "ERROR" });
  });

  it.runIf(clamdAvailable)(
    "clamav driver (real clamd INSTREAM): infected and clean files",
    async () => {
      const infected = Buffer.concat([Buffer.from("%PDF-1.4 "), Buffer.from(fx.EICAR, "latin1")]);
      const r = await clamdScan(infected, { host: "127.0.0.1", port: 3310 });
      expect(r.result).toBe("INFECTED");
      expect(r.detail).toMatch(/EICAR/i);
      const clean = await fx.makeReceiptPdf(fx.receiptLines({ reference: fx.sandboxRef() }));
      expect(
        await scanFile(clean, { scanner: "clamav", clamav: { host: "127.0.0.1", port: 3310 } }),
      ).toMatchObject({ engine: "builtin+clamav", result: "CLEAN" });
    },
  );
});

// ── Storage ────────────────────────────────────────────────────────────────

describe("private encrypted storage", () => {
  it("encrypts at rest, binds ciphertext to its key and detects tampering", async () => {
    const key = "biz1/rec1/original";
    const secret = Buffer.from("receipt bytes with PII: Abebe Kebede 0911223344");
    const blob = encrypt(secret, key);
    expect(blob.includes(Buffer.from("Abebe"))).toBe(false);
    expect(decrypt(blob, key).equals(secret)).toBe(true);
    expect(() => decrypt(blob, "biz2/rec1/original")).toThrow();
    const tampered = Buffer.from(blob);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => decrypt(tampered, key)).toThrow();
  });

  it("rejects keys that could escape the storage root", async () => {
    const storage = getStorage();
    for (const bad of ["../x/y", "a/../../etc/passwd", "/abs/x/y", "a/b"]) {
      await expect(storage.put(bad, Buffer.from("x"))).rejects.toThrow(/Invalid storage key/);
    }
  });
});

// ── OCR engines & extraction (pure) ────────────────────────────────────────

describe("OCR engines", () => {
  it("parses Tesseract TSV into lines with 0–1 confidence", () => {
    const tsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "5\t1\t1\t1\t1\t1\t0\t0\t1\t1\t96.5\tAmount:",
      "5\t1\t1\t1\t1\t2\t0\t0\t1\t1\t91\tETB",
      "5\t1\t1\t1\t2\t1\t0\t0\t1\t1\t-1\t",
      "5\t1\t1\t1\t2\t2\t0\t0\t1\t1\t40\tSBX1",
    ].join("\n");
    const r = parseTesseractTsv(tsv);
    expect(r.lines.map((l) => l.text)).toEqual(["Amount: ETB", "SBX1"]);
    expect(r.lines[0].words[0].confidence).toBeCloseTo(0.965);
    expect(r.confidence).toBeGreaterThan(0.6);
  });

  it("Google Cloud Vision engine: request shape and response parsing (mocked HTTP)", async () => {
    const calls = [];
    const word = (text, brk, confidence = 0.98) => ({
      confidence,
      symbols: [...text].map((c, i) => ({
        text: c,
        ...(i === text.length - 1 && brk ? { property: { detectedBreak: { type: brk } } } : {}),
      })),
    });
    const fetchImpl = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return new Response(
        JSON.stringify({
          responses: [
            {
              fullTextAnnotation: {
                pages: [
                  {
                    blocks: [
                      {
                        paragraphs: [
                          {
                            words: [
                              word("Amount:", "SPACE"),
                              word("ETB", "SPACE"),
                              word("1,500.00", "LINE_BREAK"),
                              word("Ref:", "SPACE"),
                              word("SBX1AAAA", "EOL_SURE_SPACE", 0.7),
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      );
    };
    const engine = createGoogleVisionEngine({ apiKey: "test-key", fetchImpl });
    const result = await engine.recognize(Buffer.from("png"));
    expect(calls[0].url).toContain("images:annotate?key=test-key");
    expect(calls[0].body.requests[0].features[0].type).toBe("DOCUMENT_TEXT_DETECTION");
    expect(result.lines.map((l) => l.text)).toEqual(["Amount: ETB 1,500.00", "Ref: SBX1AAAA"]);
    expect(result.lines[1].words[1].confidence).toBe(0.7);
    expect(parseVisionResponse({}).text).toBe("");
    await expect(
      createGoogleVisionEngine({
        apiKey: "k",
        fetchImpl: async () => new Response("no", { status: 403 }),
      }).recognize(Buffer.from("x")),
    ).rejects.toThrow(/403/);
  });
});

const ocrOf = (lines, confidence = 0.95) => ({
  text: lines.join("\n"),
  lines: lines.map((text) => ({
    text,
    words: text.split(/\s+/).map((w) => ({ text: w, confidence })),
  })),
  confidence,
});

describe("field extraction", () => {
  it("extracts every field with a confidence", () => {
    const f = extractReceiptFields(ocrOf(fx.receiptLines({ reference: "SBX1ACDEFGHJ" })), {
      now: new Date("2026-12-02"),
    });
    expect(f.providerCode).toMatchObject({ value: "sandbox" });
    expect(f.transactionReference).toMatchObject({ value: "SBX1ACDEFGHJ", confidence: 0.95 });
    expect(f.amount.value).toBe("1500.00");
    expect(f.currency.value).toBe("ETB");
    expect(f.date.value).toBe("2026-12-01");
    expect(f.time.value).toBe("14:32");
    expect(f.sender.value).toBe("Abebe Kebede");
    expect(f.receiver.value).toBe("Merkato Traders");
  });

  it("ignores fee lines and maps Birr/Br to ETB", () => {
    const f = extractReceiptFields(
      ocrOf(["telebirr", "Service charge: 5.00 Birr", "Total paid: 2,350.50 Birr"]),
    );
    expect(f.amount.value).toBe("2350.50");
    expect(f.currency.value).toBe("ETB");
    expect(f.providerCode.value).toBe("telebirr");
  });

  it("lowers confidence for ambiguous dates, suspected Ethiopian-calendar years and unlabelled values", () => {
    const now = new Date("2026-12-02");
    const ambiguous = extractReceiptFields(ocrOf(["Date: 03/04/2026"]), { now }).date;
    expect(ambiguous.value).toBe("2026-04-03");
    expect(ambiguous.confidence).toBeCloseTo(0.665, 1);
    expect(extractReceiptFields(ocrOf(["Date: 25/03/2026"]), { now }).date.confidence).toBe(0.95);
    expect(extractReceiptFields(ocrOf(["Date: 22/03/2019"]), { now }).date).toMatchObject({
      confidence: 0.38,
      note: expect.stringMatching(/Ethiopian/),
    });
    const unlabelled = extractReceiptFields(
      ocrOf(["PaySure Sandbox", "SBX1ACDEFGHJ", "ETB 99.00"]),
    );
    expect(unlabelled.transactionReference).toMatchObject({
      value: "SBX1ACDEFGHJ",
      note: expect.stringMatching(/format/),
    });
    expect(unlabelled.transactionReference.confidence).toBeLessThan(0.85);
    expect(unlabelled.amount.confidence).toBeLessThan(0.8);
  });

  it("flags references that don't match the provider format instead of fixing them", () => {
    const f = extractReceiptFields(ocrOf(["PaySure Sandbox", "Transaction ID: SBX9ACDEFGHJ"]));
    expect(f.transactionReference).toMatchObject({
      value: "SBX9ACDEFGHJ",
      note: expect.any(String),
    });
    expect(f.transactionReference.confidence).toBeLessThan(0.5);
  });

  it("assessment: unreadable, missing, uncertain and unsupported-provider receipts need review", () => {
    const base = { ocrConfidence: 0.9, textLength: 200, availableProviderCodes: ["sandbox"] };
    const good = effectiveFields(
      extractReceiptFields(ocrOf(fx.receiptLines({ reference: "SBX1ACDEFGHJ" }))),
      null,
    );
    expect(assessReceipt({ ...base, fields: good })).toMatchObject({
      status: "READY",
      reasons: [],
    });
    expect(
      assessReceipt({
        ...base,
        textLength: 3,
        ocrConfidence: 0.1,
        fields: effectiveFields({}, null),
      }).reasons[0],
    ).toMatch(/unreadable/);
    const low = effectiveFields(
      extractReceiptFields(ocrOf(fx.receiptLines({ reference: "SBX1ACDEFGHJ" }), 0.5)),
      null,
    );
    expect(assessReceipt({ ...base, fields: low })).toMatchObject({
      status: "NEEDS_REVIEW",
      uncertain: expect.arrayContaining(["transactionReference", "amount"]),
    });
    const tele = effectiveFields(
      extractReceiptFields(ocrOf(["telebirr", "Transaction ID: ABC123XYZ9", "Amount: ETB 10.00"])),
      null,
    );
    expect(assessReceipt({ ...base, fields: tele }).reasons.join(" ")).toMatch(
      /pending authorization/,
    );
  });
});

// ── Full pipeline with real OCR ────────────────────────────────────────────

async function storedFiles(receiptId) {
  const r = await db.receipt.findUnique({ where: { id: receiptId } });
  const dir = path.join(STORAGE_DIR, r.businessId, receiptId);
  return existsSync(dir) ? readdir(dir) : [];
}

describe("receipt pipeline (Tesseract + pdftoppm)", () => {
  it("PDF receipt → stored encrypted → OCR → READY with extracted fields and confidence", async () => {
    const reference = await fx.readableRef("1");
    const { receiptId, status } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference })),
      "../../evil.png",
    );
    expect(status).toBe("READY");
    const r = await getReceipt(owner.ctx, receiptId);
    expect(r).toMatchObject({
      mimeType: "application/pdf",
      originalFilename: "evil.png",
      scanResult: "CLEAN",
      ocrEngine: "tesseract",
      pageCount: 1,
    });
    expect(r.ocrConfidence).toBeGreaterThan(0.8);
    expect(r.extracted.transactionReference.value).toBe(reference);
    expect(r.extracted.amount.value).toBe("1500.00");
    expect(r.extracted.transactionReference.confidence).toBeGreaterThanOrEqual(0.7);
    expect(r.events.map((e) => e.type).reverse()).toEqual([
      "UPLOADED",
      "SCAN_PASSED",
      "OCR_COMPLETED",
    ]);
    const files = await storedFiles(receiptId);
    expect(files.sort()).toEqual(["original", "page-1.png"]);
    const onDisk = await readFile(path.join(STORAGE_DIR, r.businessId, receiptId, "original"));
    expect(onDisk.subarray(0, 4).toString()).toBe("PSE1");
    expect(onDisk.includes(Buffer.from("%PDF"))).toBe(false);
    const preview = await getReceiptPageImage(owner.ctx, receiptId, 1);
    expect((await sharp(preview).metadata()).format).toBe("png");
  });

  it("JPEG receipt: EXIF metadata is stripped from the stored page image", async () => {
    const jpeg = await fx.receiptJpegWithExif(
      fx.receiptLines({ reference: await fx.readableRef("1") }),
    );
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const { receiptId, status } = await upload(owner.ctx, jpeg, "photo.jpg");
    expect(status).toBe("READY");
    const page = await getReceiptPageImage(owner.ctx, receiptId, 1);
    const metaOut = await sharp(page).metadata();
    expect(metaOut.exif).toBeUndefined();
    expect(page.includes(Buffer.from("secret-location"))).toBe(false);
  });

  it("unreadable receipt → NEEDS_REVIEW", async () => {
    const { receiptId, status } = await upload(owner.ctx, await fx.blankPng(), "blank.png");
    expect(status).toBe("NEEDS_REVIEW");
    const r = await getReceipt(owner.ctx, receiptId);
    expect(r.reviewReasons[0]).toMatch(/unreadable/);
  });

  it("malware and invalid files are recorded as REJECTED and never stored", async () => {
    const infected = await upload(
      owner.ctx,
      await fx.pdfWithEicar(fx.receiptLines({ reference: fx.sandboxRef() })),
    );
    expect(infected).toMatchObject({
      status: "REJECTED",
      reason: expect.stringMatching(/malware/),
    });
    const html = await upload(owner.ctx, Buffer.from("<html>"), "receipt.jpg");
    expect(html).toMatchObject({
      status: "REJECTED",
      reason: expect.stringMatching(/JPEG, PNG and PDF/),
    });
    for (const id of [infected.receiptId, html.receiptId]) {
      const r = await db.receipt.findUnique({ where: { id }, include: { events: true } });
      expect(r.storageKey).toBeNull();
      expect(await storedFiles(id)).toEqual([]);
      expect(r.events[0].type).toMatch(/SCAN_FAILED|FILE_REJECTED/);
    }
  });

  it("an identical file uploaded again is flagged for review (possible reuse)", async () => {
    const pdf = await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") }));
    expect((await upload(owner.ctx, pdf)).status).toBe("READY");
    const second = await upload(owner.ctx, pdf);
    expect(second.status).toBe("NEEDS_REVIEW");
    expect((await getReceipt(owner.ctx, second.receiptId)).reviewReasons.join(" ")).toMatch(
      /identical file/,
    );
  });
});

describe("correction and verification", () => {
  it("OCR result alone never verifies: submission goes to the provider, receipt has no VERIFIED state", async () => {
    expect(Object.keys(ReceiptStatus)).not.toContain("VERIFIED");
    const reference = await fx.readableRef("1");
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference })),
    );
    const before = await getReceipt(owner.ctx, receiptId);
    expect(before.transactionId).toBeNull();
    expect(await db.paymentTransaction.count({ where: { transactionReference: reference } })).toBe(
      0,
    );

    const result = await submitReceipt(owner.ctx, receiptId, submitInput(), meta);
    expect(result.outcome).toBe("VERIFIED");
    const after = await getReceipt(owner.ctx, receiptId);
    expect(after.status).toBe("SUBMITTED");
    expect(after.attempt).toMatchObject({ outcome: "VERIFIED", source: "RECEIPT" });
    expect(after.transaction.status).toBe("VERIFIED");
    await expect(submitReceipt(owner.ctx, receiptId, submitInput(), meta)).rejects.toMatchObject({
      code: "RECEIPT_LOCKED",
    });
  });

  it("the provider decides: a receipt claiming 1,500 against a 2,000 order is a mismatch", async () => {
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("2") })),
    );
    expect(
      (await submitReceipt(owner.ctx, receiptId, submitInput({ expectedAmount: "2000.00" }), meta))
        .outcome,
    ).toBe("MISMATCH");
  });

  it("provider errors leave the receipt unverified", async () => {
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("7") })),
    );
    expect((await submitReceipt(owner.ctx, receiptId, submitInput(), meta)).outcome).toBe(
      "PROVIDER_ERROR",
    );
    expect((await getReceipt(owner.ctx, receiptId)).transaction.status).toBe("PROVIDER_ERROR");
  });

  it("re-using a receipt for an already verified payment is caught as DUPLICATE", async () => {
    const reference = await fx.readableRef("1");
    const first = await upload(owner.ctx, await fx.makeReceiptPdf(fx.receiptLines({ reference })));
    await submitReceipt(owner.ctx, first.receiptId, submitInput(), meta);
    const copy = await upload(
      owner.ctx,
      await fx.receiptPng(fx.receiptLines({ reference })),
      "copy.png",
    );
    expect(
      (
        await submitReceipt(
          owner.ctx,
          copy.receiptId,
          submitInput({ externalOrderId: "OTHER-ORDER" }),
          meta,
        )
      ).outcome,
    ).toBe("DUPLICATE");
  });

  it("corrections are logged with previous values and can make a receipt ready", async () => {
    const { receiptId } = await upload(owner.ctx, await fx.blankPng(), "blank.png");
    const reference = await fx.readableRef("1");
    const res = await correctReceiptFields(
      owner.ctx,
      receiptId,
      {
        providerCode: "sandbox",
        transactionReference: reference.toLowerCase(),
        amount: "1,500",
        currency: "ETB",
      },
      meta,
    );
    expect(res).toMatchObject({ status: "READY", changes: 4 });
    const r = await getReceipt(owner.ctx, receiptId);
    expect(r.corrections.transactionReference).toMatchObject({
      value: reference,
      previous: null,
      by: owner.ctx.user.id,
    });
    expect(r.corrections.amount.value).toBe("1500.00");
    expect(r.events.filter((e) => e.type === "FIELD_CORRECTED")).toHaveLength(4);
    await expect(
      correctReceiptFields(owner.ctx, receiptId, { amount: "abc" }, meta),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      correctReceiptFields(owner.ctx, receiptId, { status: "SUBMITTED" }, meta),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect((await submitReceipt(owner.ctx, receiptId, submitInput(), meta)).outcome).toBe(
      "VERIFIED",
    );
  });

  it("confirming a low-confidence OCR value unchanged counts as a correction", async () => {
    const { receiptId } = await upload(owner.ctx, await fx.blankPng());
    await db.receipt.update({
      where: { id: receiptId },
      data: {
        extracted: {
          providerCode: { value: "sandbox", confidence: 0.99 },
          transactionReference: { value: fx.sandboxRef("1"), confidence: 0.5 },
          amount: { value: "10.00", confidence: 0.99 },
          currency: { value: "ETB", confidence: 0.99 },
        },
        ocrText: "x".repeat(50),
        ocrConfidence: 0.9,
      },
    });
    const r = await getReceipt(owner.ctx, receiptId);
    const res = await correctReceiptFields(
      owner.ctx,
      receiptId,
      { transactionReference: r.extracted.transactionReference.value, amount: "10.00" },
      meta,
    );
    expect(res).toMatchObject({ status: "READY", changes: 1 }); // amount was already confident
  });
});

describe("review queue, permissions and isolation", () => {
  it("receipts needing review can only be submitted by reviewers", async () => {
    const pdf = await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") }));
    await upload(verifier.ctx, pdf);
    const dup = await upload(verifier.ctx, pdf); // identical file → NEEDS_REVIEW
    await expect(
      submitReceipt(verifier.ctx, dup.receiptId, submitInput(), meta),
    ).rejects.toMatchObject({ code: "RECEIPT_NEEDS_REVIEW" });
    expect((await submitReceipt(finance.ctx, dup.receiptId, submitInput(), meta)).outcome).toBe(
      "VERIFIED",
    );
  });

  it("dismissing requires review permission and a reason; dismissed receipts are closed", async () => {
    const { receiptId } = await upload(owner.ctx, await fx.blankPng());
    await expect(
      dismissReceipt(verifier.ctx, receiptId, "not a receipt", meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(dismissReceipt(finance.ctx, receiptId, "", meta)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await dismissReceipt(finance.ctx, receiptId, "Not a payment receipt", meta);
    await expect(submitReceipt(owner.ctx, receiptId, submitInput(), meta)).rejects.toMatchObject({
      code: "RECEIPT_LOCKED",
    });
    const queue = await listReceipts(owner.ctx, { status: "NEEDS_REVIEW" });
    expect(queue.items.some((r) => r.id === receiptId)).toBe(false);
    expect(queue.counts.DISMISSED).toBeGreaterThan(0);
  });

  it("viewers can read but not upload; other businesses see nothing", async () => {
    await expect(upload(viewer.ctx, await fx.blankPng())).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    expect((await getReceipt(viewer.ctx, receiptId)).id).toBe(receiptId);
    await expect(getReceipt(other.ctx, receiptId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getReceiptPageImage(other.ctx, receiptId, 1)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      correctReceiptFields(other.ctx, receiptId, { amount: "1.00" }, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(submitReceipt(other.ctx, receiptId, submitInput(), meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(dismissReceipt(other.ctx, receiptId, "nope", meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await listReceipts(other.ctx)).items.some((r) => r.id === receiptId)).toBe(false);
  });

  it("receipt events are append-only in the database", async () => {
    const { receiptId } = await upload(owner.ctx, await fx.blankPng());
    const ev = await db.receiptEvent.findFirst({ where: { receiptId } });
    await expect(
      db.receiptEvent.update({ where: { id: ev.id }, data: { type: "SUBMITTED" } }),
    ).rejects.toThrow(/append-only/);
    await expect(db.receiptEvent.delete({ where: { id: ev.id } })).rejects.toThrow(/append-only/);
  });

  it("re-processing re-runs OCR on the stored file", async () => {
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    expect((await reprocessReceipt(owner.ctx, receiptId, meta)).status).toBe("READY");
    expect(
      (await getReceipt(owner.ctx, receiptId)).events.some((e) => e.type === "REPROCESSED"),
    ).toBe(true);
  });
});

describe("retention", () => {
  it("purges original files, page images and raw OCR text after the retention period", async () => {
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    const keep = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    expect(await storedFiles(receiptId)).toHaveLength(2);
    await db.receipt.update({
      where: { id: receiptId },
      data: { retentionUntil: new Date(Date.now() - 1000) },
    });

    const { purged } = await purgeExpiredReceiptFiles();
    expect(purged).toBeGreaterThanOrEqual(1);
    const r = await getReceipt(owner.ctx, receiptId);
    expect(r).toMatchObject({ storageKey: null, pageKeys: [], ocrText: null });
    expect(r.fileDeletedAt).not.toBeNull();
    expect(r.extracted.transactionReference.value).toMatch(/^SBX1/); // business record kept
    expect(r.events[0].type).toBe("FILE_PURGED");
    expect(await storedFiles(receiptId)).toEqual([]);
    await expect(getReceiptPageImage(owner.ctx, receiptId, 1)).rejects.toMatchObject({
      code: "FILE_PURGED",
      status: 410,
    });
    expect(await storedFiles(keep.receiptId)).toHaveLength(2); // not yet expired
    expect((await purgeExpiredReceiptFiles()).purged).toBe(0); // idempotent
  });
});

describe("queue processing", () => {
  it("processReceipt is idempotent and only handles PROCESSING receipts", async () => {
    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    expect(await processReceipt(owner.ctx.business.id, receiptId)).toEqual({ status: "READY" });
    expect(await processReceipt(other.ctx.business.id, receiptId)).toEqual({ status: "MISSING" }); // tenant-scoped
  });
});

const redisUp = await new Promise((resolve) => {
  const s = net.connect({ host: "127.0.0.1", port: 6379 }, () => {
    s.end();
    resolve(true);
  });
  s.on("error", () => resolve(false));
});

describe("BullMQ worker (real Redis)", () => {
  const redisUrl = "redis://127.0.0.1:6379";
  it.runIf(redisUp)("processes queued receipts and runs the purge job", async () => {
    const { Queue, QueueEvents } = await import("bullmq");
    const IORedis = (await import("ioredis")).default;
    const { startReceiptWorker } = await import("@/workers/receipt-worker");
    const { QUEUE_NAMES } = await import("@/lib/queue/queues");

    const { receiptId } = await upload(
      owner.ctx,
      await fx.makeReceiptPdf(fx.receiptLines({ reference: await fx.readableRef("1") })),
    );
    await db.receipt.update({
      where: { id: receiptId },
      data: { status: "PROCESSING", extracted: null },
    }); // as if just queued

    const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    const queue = new Queue(QUEUE_NAMES.RECEIPT_OCR, { connection });
    const events = new QueueEvents(QUEUE_NAMES.RECEIPT_OCR, {
      connection: new IORedis(redisUrl, { maxRetriesPerRequest: null }),
    });
    const worker = startReceiptWorker({ redisUrl });
    try {
      await events.waitUntilReady();
      const job = await queue.add(
        "process",
        { businessId: owner.ctx.business.id, receiptId },
        { jobId: `test-${receiptId}` },
      );
      expect(await job.waitUntilFinished(events, 60_000)).toEqual({ status: "READY" });
      expect((await getReceipt(owner.ctx, receiptId)).extracted.transactionReference.value).toMatch(
        /^SBX1/,
      );
      const purge = await queue.add("purge-expired", {});
      expect(await purge.waitUntilFinished(events, 60_000)).toMatchObject({
        purged: expect.any(Number),
      });
      const bad = await queue.add("process", { businessId: 42 });
      await expect(bad.waitUntilFinished(events, 60_000)).rejects.toThrow(/invalid job payload/);
    } finally {
      await worker.close();
      await events.close();
      await queue.obliterate({ force: true });
      await queue.close();
    }
  });
});
