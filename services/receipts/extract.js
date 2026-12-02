import {
  detectProviderFromText,
  getProviderDefinition,
  normalizeReference,
} from "@/lib/providers/catalogue";
import { AMOUNT_PATTERN, normalizeAmount } from "@/lib/utils/money";

/**
 * Turns OCR output into candidate payment fields. Pure function.
 *
 * Each field is `{ value, confidence, raw }` or null. `confidence` combines
 * the OCR engine's character confidence for the words involved with how
 * certain the parse is (labelled vs. guessed, format valid vs. invalid). It
 * describes the *reading*, never the payment. Characters are never silently
 * "corrected"; low-confidence fields are flagged for a person to check.
 */

export const RECEIPT_FIELDS = [
  "providerCode",
  "transactionReference",
  "amount",
  "currency",
  "date",
  "time",
  "sender",
  "receiver",
];
export const REQUIRED_FIELDS = ["providerCode", "transactionReference", "amount", "currency"];
export const CONFIDENCE_THRESHOLD = 0.8;
/**
 * OCR engines are poorly calibrated on random alphanumeric codes (Tesseract
 * reported ~72% mean confidence on IDs it read 95% exactly in our benchmark).
 * A reference that also matches the provider's strict format may pass at a
 * lower threshold: a misread can only make the provider answer NOT_FOUND,
 * never a false VERIFIED. Displayed confidence is never altered.
 */
export const FORMAT_VALIDATED_REFERENCE_THRESHOLD = 0.6;

function thresholdFor(key, field) {
  if (key === "transactionReference" && field && !field.note)
    return FORMAT_VALIDATED_REFERENCE_THRESHOLD;
  return CONFIDENCE_THRESHOLD;
}

const CURRENCY_ALIASES = {
  ETB: "ETB",
  BIRR: "ETB",
  BR: "ETB",
  USD: "USD",
  $: "USD",
  EUR: "EUR",
  KES: "KES",
  KSH: "KES",
};
const MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const clamp = (n) => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Mean confidence of the words on `line` that make up `fragment`. */
function confidenceOf(line, fragment) {
  const target = norm(fragment);
  const words = line.words.filter((w) => {
    const n = norm(w.text);
    return n && (target.includes(n) || n.includes(target));
  });
  const pool = words.length ? words : line.words;
  return pool.length ? pool.reduce((s, w) => s + w.confidence, 0) / pool.length : 0;
}

function field(value, line, fragment, certainty, extra = {}) {
  return {
    value,
    confidence: clamp(confidenceOf(line, fragment) * certainty),
    raw: line.text,
    ...extra,
  };
}

function findLabelled(lines, labelPattern) {
  for (const line of lines) {
    const m = labelPattern.exec(line.text);
    if (m) return { line, match: m };
  }
  return null;
}

function extractProvider(ocr) {
  const hit = detectProviderFromText(ocr.text);
  if (!hit) return null;
  const line = ocr.lines.find((l) => l.text.toLowerCase().includes(hit.keyword)) ?? ocr.lines[0];
  return field(hit.code, line, hit.keyword, 1);
}

const REF_LABEL =
  /\b(?:transaction\s*(?:id|no\.?|number|ref(?:erence)?)|txn\s*(?:id|no\.?|ref)|trans\.?\s*ref|reference\s*(?:no\.?|number|id)?|ref\s*(?:no\.?|number|id)|receipt\s*(?:no\.?|number))\s*[:#.\-]?\s*([A-Za-z0-9][A-Za-z0-9\-]{4,40})/i;

function extractReference(ocr, provider) {
  const rule = provider?.transactionId;
  const valid = (v) =>
    rule ? new RegExp(rule.pattern).test(normalizeReference(provider, v)) : true;
  const labelled = findLabelled(ocr.lines, REF_LABEL);
  if (labelled) {
    const raw = labelled.match[1];
    const value = provider ? normalizeReference(provider, raw) : raw.toUpperCase();
    const certainty = !provider ? 0.7 : valid(raw) ? 1 : 0.4;
    return field(
      value,
      labelled.line,
      raw,
      certainty,
      valid(raw) ? {} : { note: "Does not match the provider's transaction ID format" },
    );
  }
  if (rule) {
    const loose = new RegExp(rule.pattern.replace(/^\^|\$$/g, ""), "i");
    for (const line of ocr.lines) {
      for (const word of line.words) {
        const candidate = normalizeReference(provider, word.text.replace(/[^A-Za-z0-9]/g, ""));
        if (loose.test(candidate) && valid(candidate))
          return field(candidate, line, word.text, 0.85, { note: "Found by format, not by label" });
      }
    }
  }
  return null;
}

const MONEY =
  /(?:(ETB|BIRR|BR|USD|EUR|KES|KSH|\$)\.?\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?!\d)\s*(ETB|BIRR|BR|USD|EUR|KES|KSH)?\b/i;
const AMOUNT_LABEL = /\b(total\s*(?:amount|paid)?|amount(?:\s*paid)?|paid|transferred|sum)\b/i;
const NOT_AMOUNT = /\b(fee|charge|commission|vat|tax|balance|service)\b/i;

function extractAmount(ocr) {
  const tryLine = (line, certainty) => {
    const after = line.text.replace(
      /^.*?\b(total\s*(?:amount|paid)?|amount(?:\s*paid)?|paid|transferred|sum)\b\s*[:\-]?/i,
      "",
    );
    const m = MONEY.exec(after);
    if (!m || !(m[1] || m[4] || /[.,]/.test(m[0]))) return null;
    const value = `${m[2].replace(/,/g, "")}${m[3] ? `.${m[3]}` : ""}`;
    if (!AMOUNT_PATTERN.test(value) || Number(value) <= 0) return null;
    const code = (m[1] || m[4] || "").toUpperCase();
    return {
      amount: field(normalizeAmount(value), line, m[2], certainty),
      currency: code ? field(CURRENCY_ALIASES[code] ?? code, line, code, certainty) : null,
    };
  };
  for (const line of ocr.lines.filter(
    (l) => AMOUNT_LABEL.test(l.text) && !NOT_AMOUNT.test(l.text),
  )) {
    const r = tryLine(line, 1);
    if (r) return r;
  }
  for (const line of ocr.lines.filter((l) => !NOT_AMOUNT.test(l.text))) {
    const r = tryLine(line, 0.6); // unlabelled money-looking value
    if (r?.currency) return r;
  }
  return { amount: null, currency: null };
}

function extractCurrencyFallback(ocr) {
  for (const line of ocr.lines) {
    const m = /\b(ETB|BIRR|USD|EUR|KES)\b/i.exec(line.text);
    if (m) return field(CURRENCY_ALIASES[m[1].toUpperCase()], line, m[1], 0.7);
  }
  return null;
}

function isoDate(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return null;
  return date.toISOString().slice(0, 10);
}

function extractDate(ocr, now = new Date()) {
  const patterns = [
    { re: /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/, parse: (m) => [+m[1], +m[2], +m[3], 1] },
    {
      re: /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/,
      // East African convention: day first. Unambiguous only if a part > 12.
      parse: (m) =>
        +m[2] > 12 ? [+m[3], +m[1], +m[2], 0.9] : [+m[3], +m[2], +m[1], +m[1] > 12 ? 1 : 0.7],
    },
    {
      re: /\b(\d{1,2})[\s-]([A-Za-z]{3,9})\.?[\s-,]+(\d{4})\b/,
      parse: (m) => [
        +m[3],
        MONTHS[m[2].toLowerCase().slice(0, 3)] ?? MONTHS[m[2].toLowerCase().slice(0, 4)],
        +m[1],
        1,
      ],
    },
    {
      re: /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/,
      parse: (m) => [+m[3], MONTHS[m[1].toLowerCase().slice(0, 3)], +m[2], 1],
    },
  ];
  for (const line of ocr.lines) {
    for (const { re, parse } of patterns) {
      const m = re.exec(line.text);
      if (!m) continue;
      const [y, mo, d, certainty] = parse(m);
      const value = mo ? isoDate(y, mo, d) : null;
      if (!value) continue;
      // Ethiopian-calendar dates run ~7-8 years behind Gregorian.
      const suspicious = y < now.getUTCFullYear() - 5 || y > now.getUTCFullYear() + 1;
      return field(
        value,
        line,
        m[0],
        suspicious ? 0.4 : certainty,
        suspicious ? { note: "Year looks unusual — possibly an Ethiopian-calendar date" } : {},
      );
    }
  }
  return null;
}

function extractTime(ocr) {
  for (const line of ocr.lines) {
    const m = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?\b/.exec(line.text);
    if (!m) continue;
    let h = +m[1];
    if (m[4]) h = (h % 12) + (/p/i.test(m[4]) ? 12 : 0);
    if (h > 23 || +m[2] > 59 || (m[3] && +m[3] > 59)) continue;
    const value = `${String(h).padStart(2, "0")}:${m[2]}${m[3] ? `:${m[3]}` : ""}`;
    return field(value, line, m[0], 1);
  }
  return null;
}

function extractParty(ocr, labels) {
  const re = new RegExp(`\\b(?:${labels})\\s*[:\\-]\\s*(.{2,120})$`, "i");
  const hit = findLabelled(ocr.lines, re);
  if (!hit) return null;
  const value = hit.match[1].trim();
  return field(value, hit.line, value, 1);
}

/**
 * @param {{ text: string, lines: Array<{ text: string, words: Array<{ text: string, confidence: number }> }>, confidence: number }} ocr
 */
export function extractReceiptFields(ocr, { now } = {}) {
  const providerField = extractProvider(ocr);
  const provider = providerField ? getProviderDefinition(providerField.value) : null;
  const { amount, currency } = extractAmount(ocr);
  return {
    providerCode: providerField,
    transactionReference: extractReference(ocr, provider),
    amount,
    currency: currency ?? extractCurrencyFallback(ocr),
    date: extractDate(ocr, now),
    time: extractTime(ocr),
    sender: extractParty(ocr, "from|sender(?:\\s*name)?|payer|paid\\s*by"),
    receiver: extractParty(
      ocr,
      "to|receiver(?:\\s*name)?|recipient|merchant|paid\\s*to|beneficiary|credited\\s*(?:to|account)",
    ),
  };
}

/** Merges OCR values with human corrections (corrections win, confidence 1). */
export function effectiveFields(extracted, corrections) {
  const out = {};
  for (const key of RECEIPT_FIELDS) {
    const c = corrections?.[key];
    out[key] = c
      ? { value: c.value, confidence: 1, source: "corrected" }
      : extracted?.[key]
        ? { ...extracted[key], source: "ocr" }
        : null;
  }
  return out;
}

/**
 * Decides whether a receipt is ready for verification or needs a person.
 * @returns {{ status: "READY" | "NEEDS_REVIEW", reasons: string[], uncertain: string[] }}
 */
export function assessReceipt({
  ocrConfidence,
  textLength,
  fields,
  availableProviderCodes,
  duplicateOf,
}) {
  const reasons = [];
  const uncertain = [];
  const labels = {
    providerCode: "provider",
    transactionReference: "transaction ID",
    amount: "amount",
    currency: "currency",
  };
  const allCorrected = REQUIRED_FIELDS.every((k) => fields[k]?.source === "corrected");

  if (!allCorrected && (textLength < 20 || ocrConfidence < 0.45))
    reasons.push("Receipt is unreadable — enter the details manually.");
  for (const key of REQUIRED_FIELDS) {
    const f = fields[key];
    if (!f?.value) reasons.push(`Could not find the ${labels[key]}.`);
    else if (f.confidence < thresholdFor(key, f)) {
      uncertain.push(key);
      reasons.push(
        `Low OCR confidence for the ${labels[key]} (${Math.round(f.confidence * 100)}%).`,
      );
    }
  }
  for (const key of ["date", "time", "sender", "receiver"]) {
    if (fields[key]?.value && fields[key].confidence < CONFIDENCE_THRESHOLD) uncertain.push(key);
  }
  const providerCode = fields.providerCode?.value;
  if (providerCode && !availableProviderCodes.includes(providerCode)) {
    const name = getProviderDefinition(providerCode)?.name ?? providerCode;
    reasons.push(
      `${name} receipts can't be verified yet — the provider integration is pending authorization.`,
    );
  }
  if (duplicateOf) reasons.push("An identical file was uploaded before — possible receipt reuse.");
  return { status: reasons.length ? "NEEDS_REVIEW" : "READY", reasons, uncertain };
}
