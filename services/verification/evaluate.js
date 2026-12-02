import { normalizeAccount } from "@/lib/providers/catalogue";
import { AMOUNT_PATTERN, amountsEqual, normalizeAmount } from "@/lib/utils/money";

/**
 * Provider amounts must be exact to the cent. Trailing zeros beyond two
 * decimals are accepted ("1500.000"); anything else ("1500.001", "abc") is
 * treated as an unconfirmable fact (null) — never rounded into a match.
 */
function parseProviderAmount(value) {
  if (value == null) return null;
  const s = String(value)
    .trim()
    .replace(/^(\d+\.\d{2})0+$/, "$1");
  return AMOUNT_PATTERN.test(s) ? normalizeAmount(s) : null;
}

/**
 * Pure decision function: turns a provider result + the business's
 * expectations into a verification outcome. VERIFIED requires the provider to
 * confirm a COMPLETED payment AND that amount, currency and receiving account
 * all match. A fact the provider didn't supply is "unavailable" (null), which
 * can never count as a match.
 *
 * @param {object} providerResult  adapter result
 * @param {{ expectedAmount: string, currency: string, expectedReceiverAccount: string }} expected
 */
export function evaluateProviderResult(providerResult, expected) {
  if (!providerResult || providerResult.kind === "ERROR") {
    return {
      outcome: "PROVIDER_ERROR",
      reason:
        providerResult?.retryable === false
          ? "The provider integration is unavailable."
          : "The provider could not be reached. Re-check later.",
      facts: { evidenceRef: null },
      checks: null,
      errorCode: providerResult?.code ?? "UNKNOWN",
    };
  }
  if (providerResult.kind === "NOT_FOUND") {
    return {
      outcome: "NOT_FOUND",
      reason: "The provider has no transaction with this ID.",
      facts: { evidenceRef: providerResult.evidenceRef ?? null },
      checks: null,
    };
  }

  const t = providerResult.transaction ?? {};
  const facts = {
    providerStatus: t.status ?? null,
    amount: parseProviderAmount(t.amount),
    currency: t.currency ?? null,
    paidAt: t.paidAt ? new Date(t.paidAt) : null,
    receiverAccount: t.receiverAccount ?? null,
    receiverName: t.receiverName ?? null,
    payerName: t.payerName ?? null,
    evidenceRef: t.evidenceRef ?? null,
  };
  const checks = {
    amount: {
      expected: normalizeAmount(expected.expectedAmount),
      actual: facts.amount,
      match: facts.amount == null ? null : amountsEqual(facts.amount, expected.expectedAmount),
    },
    currency: {
      expected: expected.currency,
      actual: facts.currency,
      match: facts.currency == null ? null : facts.currency === expected.currency,
    },
    receiver: {
      expected: expected.expectedReceiverAccount,
      actual: facts.receiverAccount,
      match:
        facts.receiverAccount == null
          ? null
          : normalizeAccount(facts.receiverAccount) ===
            normalizeAccount(expected.expectedReceiverAccount),
    },
  };

  if (t.status === "PENDING") {
    return {
      outcome: "PENDING",
      reason: "The provider reports this payment is not settled yet. Re-check later.",
      facts,
      checks,
    };
  }
  if (t.status === "FAILED" || t.status === "REVERSED") {
    return {
      outcome: "FAILED",
      reason: `The provider reports this payment as ${t.status.toLowerCase()}.`,
      facts,
      checks,
    };
  }
  if (t.status !== "COMPLETED") {
    return {
      outcome: "PENDING",
      reason: "The provider returned an unrecognised payment status.",
      facts,
      checks,
    };
  }

  const failed = Object.entries(checks)
    .filter(([, c]) => c.match === false)
    .map(([k]) => k);
  const unavailable = Object.entries(checks)
    .filter(([, c]) => c.match === null)
    .map(([k]) => k);
  if (failed.length > 0) {
    const labels = { amount: "amount", currency: "currency", receiver: "receiving account" };
    return {
      outcome: "MISMATCH",
      reason: `Payment found, but the ${failed.map((f) => labels[f]).join(" and ")} did not match.`,
      facts,
      checks,
    };
  }
  if (unavailable.length > 0) {
    return {
      outcome: "PENDING",
      reason: `The provider did not confirm the ${unavailable.join(" and ")}. Manual follow-up required.`,
      facts,
      checks,
    };
  }
  return {
    outcome: "VERIFIED",
    reason:
      "The provider confirmed a completed payment matching the amount, currency and receiving account.",
    facts,
    checks,
  };
}
