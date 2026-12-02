import { createHash } from "node:crypto";
import { fromMinorUnits, toMinorUnits } from "@/lib/utils/money";

/**
 * PaySure Sandbox adapter — a deterministic TEST provider. The 4th character
 * of the reference selects a scenario (see SANDBOX_SCENARIOS). It never
 * contacts a real payment system and is only reachable when the sandbox is
 * enabled; every result it produces is stored with environment = SANDBOX.
 */
export const sandboxAdapter = {
  code: "sandbox",
  async verify({ transactionReference, expectedAmount, currency, expectedReceiverAccount }) {
    const evidenceRef = `sbx_ev_${createHash("sha256").update(transactionReference).digest("hex").slice(0, 16)}`;
    const paidAt = new Date(Date.now() - 90 * 60 * 1000);
    const base = {
      reference: transactionReference,
      amount: expectedAmount,
      currency,
      paidAt,
      receiverAccount: expectedReceiverAccount,
      receiverName: "Sandbox Merchant",
      payerName: "Sandbox Customer",
      evidenceRef,
    };
    switch (transactionReference[3]) {
      case "1":
        return { kind: "FOUND", transaction: { ...base, status: "COMPLETED" } };
      case "2": {
        const lower =
          toMinorUnits(expectedAmount) > 100n ? toMinorUnits(expectedAmount) - 100n : 1n;
        return {
          kind: "FOUND",
          transaction: { ...base, status: "COMPLETED", amount: fromMinorUnits(lower) },
        };
      }
      case "3":
        return {
          kind: "FOUND",
          transaction: {
            ...base,
            status: "COMPLETED",
            receiverAccount: "SANDBOX0000000000",
            receiverName: "Another Merchant",
          },
        };
      case "4":
        return { kind: "FOUND", transaction: { ...base, status: "PENDING", paidAt: null } };
      case "5":
        return { kind: "FOUND", transaction: { ...base, status: "REVERSED" } };
      case "6":
        return { kind: "NOT_FOUND", evidenceRef };
      default:
        return {
          kind: "ERROR",
          code: "UPSTREAM_TIMEOUT",
          message: "Sandbox provider timed out",
          retryable: true,
        };
    }
  },
};
