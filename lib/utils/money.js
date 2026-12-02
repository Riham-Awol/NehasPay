/**
 * Exact money handling. Amounts travel as decimal strings ("1500.00") and
 * are compared as integer minor units (BigInt) — never as floats.
 */
export const AMOUNT_PATTERN = /^\d{1,13}(\.\d{1,2})?$/;

export function toMinorUnits(value) {
  const s = String(value).trim();
  if (!AMOUNT_PATTERN.test(s)) throw new Error(`Invalid amount: ${s}`);
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
}

export function fromMinorUnits(minor) {
  const n = BigInt(minor);
  const sign = n < 0n ? "-" : "";
  const abs = n < 0n ? -n : n;
  return `${sign}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`;
}

/** Normalises any accepted amount input to a 2-decimal string. */
export function normalizeAmount(value) {
  return fromMinorUnits(toMinorUnits(value));
}

export function amountsEqual(a, b) {
  return toMinorUnits(a) === toMinorUnits(b);
}

/** Formats a decimal string / Prisma Decimal for display. */
export function formatMoney(value, currency, locale = "en-US") {
  if (value === null || value === undefined) return null;
  const n = Number(String(value));
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}
