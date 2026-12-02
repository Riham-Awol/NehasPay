/**
 * Payment provider catalogue — client-safe metadata only (no adapters, no
 * secrets). Validation rules here drive both the verification form and the
 * server-side schema, so "validate according to provider requirements" has a
 * single source of truth.
 *
 * availability:
 *   "sandbox"  — PaySure test provider; returns simulated data, never real
 *                payments. Disabled when APP_ENV=production unless enabled.
 *   "live"     — real integration with an authorised adapter (none yet).
 *   "pending"  — listed for roadmap visibility; cannot be selected until an
 *                authorised integration and its documented formats exist.
 */

export const SANDBOX_SCENARIOS = [
  {
    digit: "1",
    example: "SBX1A2B3C4D5",
    outcome: "VERIFIED",
    label: "Completed payment matching your expected amount, currency and receiver",
  },
  {
    digit: "2",
    example: "SBX2A2B3C4D5",
    outcome: "MISMATCH",
    label: "Completed payment for a different amount",
  },
  {
    digit: "3",
    example: "SBX3A2B3C4D5",
    outcome: "MISMATCH",
    label: "Completed payment to a different receiving account",
  },
  {
    digit: "4",
    example: "SBX4A2B3C4D5",
    outcome: "PENDING",
    label: "Payment not yet settled by the provider",
  },
  {
    digit: "5",
    example: "SBX5A2B3C4D5",
    outcome: "FAILED",
    label: "Payment reversed by the provider",
  },
  {
    digit: "6",
    example: "SBX6A2B3C4D5",
    outcome: "NOT_FOUND",
    label: "No such transaction at the provider",
  },
  {
    digit: "7",
    example: "SBX7A2B3C4D5",
    outcome: "PROVIDER_ERROR",
    label: "Provider unavailable (timeout)",
  },
];

export const PROVIDER_CATALOGUE = [
  {
    code: "sandbox",
    name: "PaySure Sandbox",
    availability: "sandbox",
    environment: "SANDBOX",
    receiptKeywords: ["paysure sandbox"],
    description:
      "Test provider for integration and training. Results are simulated — never real payments.",
    currencies: ["ETB", "USD", "EUR", "KES"],
    receiverTypes: ["BANK_ACCOUNT", "MOBILE_WALLET", "OTHER"],
    transactionId: {
      pattern: "^SBX[1-7][A-Z0-9]{8}$",
      example: "SBX1A2B3C4D5",
      hint: "12 characters: SBX, a scenario digit 1–7, then 8 letters or digits.",
      uppercase: true,
    },
    amount: { min: "0.01", max: "1000000.00" },
  },
  {
    code: "telebirr",
    name: "telebirr",
    receiptKeywords: ["telebirr", "tele birr"],
    availability: "pending",
    environment: "LIVE",
    description: "Mobile money. Integration pending provider authorization.",
    currencies: ["ETB"],
    receiverTypes: ["MOBILE_WALLET"],
  },
  {
    code: "cbe-birr",
    name: "CBE Birr",
    receiptKeywords: ["cbe birr", "cbebirr"],
    availability: "pending",
    environment: "LIVE",
    description: "Mobile money. Integration pending provider authorization.",
    currencies: ["ETB"],
    receiverTypes: ["MOBILE_WALLET"],
  },
  {
    code: "cbe",
    name: "Commercial Bank of Ethiopia",
    receiptKeywords: ["commercial bank of ethiopia"],
    availability: "pending",
    environment: "LIVE",
    description: "Bank transfers. Integration pending provider authorization.",
    currencies: ["ETB"],
    receiverTypes: ["BANK_ACCOUNT"],
  },
];

/** Most specific keywords first (e.g. "cbe birr" before the bank). */
export function detectProviderFromText(text) {
  const haystack = String(text).toLowerCase();
  const candidates = PROVIDER_CATALOGUE.flatMap((p) =>
    (p.receiptKeywords ?? []).map((k) => ({ code: p.code, keyword: k })),
  );
  candidates.sort((a, b) => b.keyword.length - a.keyword.length);
  return candidates.find((c) => haystack.includes(c.keyword)) ?? null;
}

export function getProviderDefinition(code) {
  return PROVIDER_CATALOGUE.find((p) => p.code === code) ?? null;
}

/** Normalises a transaction reference the way the provider expects it. */
export function normalizeReference(provider, value) {
  const trimmed = String(value ?? "").replace(/\s+/g, "");
  return provider?.transactionId?.uppercase ? trimmed.toUpperCase() : trimmed;
}

/** Normalises account numbers for comparison (ignores spaces, dashes, case). */
export function normalizeAccount(value) {
  return String(value ?? "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
}
