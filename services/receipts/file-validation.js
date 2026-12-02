import { PDFDict, PDFDocument, PDFName, PDFStream } from "pdf-lib";
import sharp from "sharp";

/**
 * Receipt file validation. The file's *content* decides its type — the
 * filename extension and the browser-declared MIME type are ignored.
 *
 * @returns {Promise<{ ok: true, mimeType: string, pageCount: number, width?: number, height?: number }
 *                 | { ok: false, code: string, reason: string }>}
 */

const SIGNATURES = [
  {
    mimeType: "image/jpeg",
    test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mimeType: "image/png",
    test: (b) =>
      b.length > 8 &&
      b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  // %PDF- must start the file (we don't accept the spec's 1 KB leading-garbage allowance).
  {
    mimeType: "application/pdf",
    test: (b) => b.length > 5 && b.subarray(0, 5).toString("latin1") === "%PDF-",
  },
];

export const ALLOWED_TYPES = SIGNATURES.map((s) => s.mimeType);

export function detectFileType(buffer) {
  return SIGNATURES.find((s) => s.test(buffer))?.mimeType ?? null;
}

// PDF features that can execute code, launch programs or smuggle files.
const DANGEROUS_KEYS = new Set([
  "JavaScript",
  "JS",
  "Launch",
  "EmbeddedFile",
  "EmbeddedFiles",
  "RichMedia",
  "XFA",
  "AA",
]);
const DANGEROUS_ACTIONS = new Set([
  "JavaScript",
  "Launch",
  "SubmitForm",
  "ImportData",
  "GoToE",
  "RichMediaExecute",
  "Rendition",
]);

function findDangerousPdfContent(doc) {
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict =
      object instanceof PDFStream ? object.dict : object instanceof PDFDict ? object : null;
    if (!dict) continue;
    for (const [key, value] of dict.entries()) {
      const name = key.asString().slice(1);
      if (DANGEROUS_KEYS.has(name)) return `PDF contains active content (/${name})`;
      if (
        name === "S" &&
        value instanceof PDFName &&
        DANGEROUS_ACTIONS.has(value.asString().slice(1))
      ) {
        return `PDF contains a ${value.asString().slice(1)} action`;
      }
    }
  }
  // Belt and braces: look for the same names in the raw bytes.
  const raw = doc.__raw;
  const hit = raw && /\/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA)\b/.exec(raw);
  return hit ? `PDF contains active content (/${hit[1]})` : null;
}

export async function validateReceiptFile(buffer, { maxBytes, maxPages, maxPixels }) {
  if (!buffer?.length) return { ok: false, code: "EMPTY", reason: "The file is empty." };
  if (buffer.length > maxBytes) {
    return {
      ok: false,
      code: "TOO_LARGE",
      reason: `The file is larger than ${(maxBytes / 1_000_000).toFixed(0)} MB.`,
    };
  }
  const mimeType = detectFileType(buffer);
  if (!mimeType) {
    return {
      ok: false,
      code: "UNSUPPORTED_TYPE",
      reason: "Only JPEG, PNG and PDF receipts are accepted (checked by file content, not name).",
    };
  }

  if (mimeType === "application/pdf") {
    let doc;
    try {
      doc = await PDFDocument.load(buffer, { updateMetadata: false, throwOnInvalidObject: true });
    } catch (error) {
      if (/encrypt/i.test(error.message))
        return {
          ok: false,
          code: "PDF_ENCRYPTED",
          reason: "Password-protected or encrypted PDFs are not accepted.",
        };
      return { ok: false, code: "PDF_INVALID", reason: "The PDF is damaged or not a valid PDF." };
    }
    doc.__raw = buffer.toString("latin1");
    if (doc.isEncrypted)
      return {
        ok: false,
        code: "PDF_ENCRYPTED",
        reason: "Password-protected or encrypted PDFs are not accepted.",
      };
    let pageCount;
    let danger;
    try {
      pageCount = doc.getPageCount();
      danger = findDangerousPdfContent(doc);
    } catch {
      return { ok: false, code: "PDF_INVALID", reason: "The PDF is damaged or not a valid PDF." };
    }
    if (pageCount < 1) return { ok: false, code: "PDF_INVALID", reason: "The PDF has no pages." };
    if (pageCount > maxPages) {
      return {
        ok: false,
        code: "TOO_MANY_PAGES",
        reason: `Receipts may have at most ${maxPages} page${maxPages === 1 ? "" : "s"} (this PDF has ${pageCount}).`,
      };
    }
    if (danger)
      return {
        ok: false,
        code: "PDF_ACTIVE_CONTENT",
        reason: `${danger}. Export the receipt again as a plain PDF or image.`,
      };
    return { ok: true, mimeType, pageCount };
  }

  // Images: decode header and pixels with a hard pixel limit (decompression-bomb guard).
  try {
    const image = sharp(buffer, { limitInputPixels: maxPixels, failOn: "error" });
    const { width, height, pages } = await image.metadata();
    if (!width || !height)
      return { ok: false, code: "IMAGE_INVALID", reason: "The image could not be read." };
    if (width * height > maxPixels)
      return { ok: false, code: "IMAGE_TOO_LARGE", reason: "The image dimensions are too large." };
    if (pages && pages > 1)
      return {
        ok: false,
        code: "IMAGE_INVALID",
        reason: "Animated or multi-frame images are not accepted.",
      };
    await image.stats(); // forces a full decode; catches truncated / corrupt data
    return { ok: true, mimeType, pageCount: 1, width, height };
  } catch (error) {
    if (/pixel limit/i.test(error.message))
      return { ok: false, code: "IMAGE_TOO_LARGE", reason: "The image dimensions are too large." };
    return {
      ok: false,
      code: "IMAGE_INVALID",
      reason: "The image is damaged or not a valid JPEG/PNG.",
    };
  }
}

/** Keeps a safe, display-only version of the uploaded filename. */
export function sanitizeFilename(name) {
  const base = String(name ?? "receipt")
    .split(/[\\/]/)
    .pop();
  const cleaned = base
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}._ -]+/gu, "_")
    .replace(/^\.+/, "")
    .trim();
  return (cleaned || "receipt").slice(0, 120);
}
