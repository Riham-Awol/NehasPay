/**
 * Phase 3/4 — provider verification, duplicate prevention, immutability,
 * manual review rules, RBAC, tenant isolation, history, metrics and exports.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { transactionsToCsv, csvCell } from "@/lib/export/csv";
import { transactionsToPdf } from "@/lib/export/pdf";
import { PROVIDER_CATALOGUE } from "@/lib/providers/catalogue";
import {
  parseHistoryFilters,
  reviewActionSchema,
  validateVerificationRequest,
} from "@/lib/validation/verification";
import { listReceivingAccounts } from "@/services/business.service";
import { __setProviderAdapterForTests, listAvailableProviders } from "@/services/providers";
import { sandboxAdapter } from "@/services/providers/sandbox.adapter";
import {
  getTransactionDetail,
  getVerificationMetrics,
  listTransactions,
  listTransactionsForExport,
} from "@/services/transactions.service";
import { evaluateProviderResult } from "@/services/verification/evaluate";
import {
  recheckTransaction,
  reviewTransaction,
  submitVerification,
} from "@/services/verification.service";
import { addMember, createOwner, meta } from "../helpers";

let owner, accountId, viewer, verifier, finance, other, otherAccountId;
let seq = 0;
const ref = (scenario) => `SBX${scenario}${(++seq).toString(36).toUpperCase().padStart(8, "0")}`;

function request(overrides = {}) {
  return {
    providerCode: "sandbox",
    transactionReference: ref("1"),
    expectedAmount: "1500.00",
    currency: "ETB",
    receivingAccountId: accountId,
    externalOrderId: `ORD-${seq}`,
    ...overrides,
  };
}

beforeAll(async () => {
  owner = await createOwner({ label: "ver", businessName: "Verify Co" });
  [{ id: accountId }] = await listReceivingAccounts(owner.ctx);
  viewer = await addMember(owner.ctx, "VIEWER");
  verifier = await addMember(owner.ctx, "VERIFIER");
  finance = await addMember(owner.ctx, "FINANCE_MANAGER");
  other = await createOwner({ label: "ver-other", businessName: "Other Co" });
  [{ id: otherAccountId }] = await listReceivingAccounts(other.ctx);
});

afterEach(() => __setProviderAdapterForTests("sandbox", null));

function countingAdapter({ delayMs = 0, impl = sandboxAdapter } = {}) {
  const adapter = {
    calls: 0,
    async verify(req) {
      adapter.calls += 1;
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return impl.verify(req);
    },
  };
  __setProviderAdapterForTests("sandbox", adapter);
  return adapter;
}

// ── Evaluator (pure) ────────────────────────────────────────────────────────

describe("evaluateProviderResult", () => {
  const expected = {
    expectedAmount: "1500.00",
    currency: "ETB",
    expectedReceiverAccount: "1000 1234-5678",
  };
  const found = (t) => ({
    kind: "FOUND",
    transaction: {
      status: "COMPLETED",
      amount: "1500",
      currency: "ETB",
      receiverAccount: "100012345678",
      paidAt: new Date(),
      evidenceRef: "ev1",
      ...t,
    },
  });

  it("VERIFIED only when completed and amount, currency and receiver all match", () => {
    expect(evaluateProviderResult(found(), expected).outcome).toBe("VERIFIED");
  });
  it("compares money exactly (no float rounding)", () => {
    expect(evaluateProviderResult(found({ amount: "1499.99" }), expected).outcome).toBe("MISMATCH");
    expect(evaluateProviderResult(found({ amount: "1500.000" }), expected).outcome).toBe(
      "VERIFIED",
    );
    // Sub-cent precision is never rounded into a match: the amount is unconfirmable.
    const subCent = evaluateProviderResult(found({ amount: "1500.001" }), expected);
    expect(subCent.outcome).toBe("PENDING");
    expect(subCent.checks.amount.match).toBeNull();
    expect(evaluateProviderResult(found({ amount: "abc" }), expected).outcome).toBe("PENDING");
  });
  it("detects currency and receiver mismatches", () => {
    expect(evaluateProviderResult(found({ currency: "USD" }), expected)).toMatchObject({
      outcome: "MISMATCH",
      checks: { currency: { match: false } },
    });
    expect(evaluateProviderResult(found({ receiverAccount: "999" }), expected)).toMatchObject({
      outcome: "MISMATCH",
      checks: { receiver: { match: false } },
    });
  });
  it("never treats a missing fact as a match", () => {
    const r = evaluateProviderResult(found({ receiverAccount: null }), expected);
    expect(r.outcome).toBe("PENDING");
    expect(r.checks.receiver.match).toBeNull();
  });
  it("maps provider states", () => {
    expect(evaluateProviderResult(found({ status: "PENDING" }), expected).outcome).toBe("PENDING");
    expect(evaluateProviderResult(found({ status: "REVERSED" }), expected).outcome).toBe("FAILED");
    expect(evaluateProviderResult({ kind: "NOT_FOUND" }, expected).outcome).toBe("NOT_FOUND");
    expect(
      evaluateProviderResult({ kind: "ERROR", code: "TIMEOUT", retryable: true }, expected).outcome,
    ).toBe("PROVIDER_ERROR");
    expect(evaluateProviderResult(found({ status: "WEIRD" }), expected).outcome).toBe("PENDING");
  });
});

// ── Provider-specific validation ────────────────────────────────────────────

describe("validation by provider requirements", () => {
  const providers = PROVIDER_CATALOGUE.filter((p) => p.code === "sandbox");
  const accounts = [{ id: "acc1", type: "BANK_ACCOUNT" }];
  const base = {
    providerCode: "sandbox",
    transactionReference: "sbx1a2b3c4d5",
    expectedAmount: "10",
    currency: "ETB",
    receivingAccountId: "acc1",
    externalOrderId: "ORD-1",
  };
  const run = (o) =>
    validateVerificationRequest({ ...base, ...o }, { providers, receivingAccounts: accounts });

  it("normalises reference and amount", () => {
    expect(run({}).data).toMatchObject({
      transactionReference: "SBX1A2B3C4D5",
      expectedAmount: "10.00",
    });
  });
  it("rejects references that don't match the provider format", () => {
    expect(
      run({ transactionReference: "SBX9A2B3C4D5" }).fieldErrors.transactionReference[0],
    ).toMatch(/Invalid PaySure Sandbox transaction ID/);
    expect(run({ transactionReference: "ABC" }).success).toBe(false);
  });
  it("rejects unsupported currencies, zero and over-limit amounts, bad decimals", () => {
    expect(run({ currency: "GBP" }).fieldErrors.currency).toBeDefined();
    expect(run({ expectedAmount: "0" }).fieldErrors.expectedAmount).toBeDefined();
    expect(run({ expectedAmount: "1000000.01" }).fieldErrors.expectedAmount).toBeDefined();
    expect(run({ expectedAmount: "10.555" }).fieldErrors.expectedAmount).toBeDefined();
  });
  it("rejects pending (unauthorised) providers and unknown accounts", () => {
    expect(run({ providerCode: "telebirr" }).fieldErrors.providerCode[0]).toMatch(
      /not available yet/,
    );
    expect(
      run({ receivingAccountId: "someone-elses" }).fieldErrors.receivingAccountId,
    ).toBeDefined();
  });
  it("requires an order ID; customer reference is optional", () => {
    expect(run({ externalOrderId: "" }).fieldErrors.externalOrderId).toBeDefined();
    expect(run({ customerReference: undefined }).success).toBe(true);
  });
  it("only the sandbox is selectable (no real provider is wired up)", () => {
    expect(listAvailableProviders().map((p) => p.code)).toEqual(["sandbox"]);
  });
});

// ── Verification pipeline ──────────────────────────────────────────────────

describe("submitVerification", () => {
  it.each([
    ["1", "VERIFIED"],
    ["2", "MISMATCH"],
    ["3", "MISMATCH"],
    ["4", "PENDING"],
    ["5", "FAILED"],
    ["6", "NOT_FOUND"],
    ["7", "PROVIDER_ERROR"],
  ])("sandbox scenario %s → %s, saved as an attempt", async (scenario, outcome) => {
    const result = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref(scenario) }),
      meta,
    );
    expect(result.outcome).toBe(outcome);
    const t = await db.paymentTransaction.findUnique({
      where: { id: result.transactionId },
      include: { attempts: true },
    });
    expect(t.status).toBe(outcome);
    expect(t.environment).toBe("SANDBOX");
    expect(t.attempts).toHaveLength(1);
    expect(t.attempts[0]).toMatchObject({
      outcome,
      source: "MANUAL",
      submittedById: owner.ctx.user.id,
    });
    if (outcome === "VERIFIED") {
      expect(t.verifiedAttemptId).toBe(t.attempts[0].id);
      expect(t.actualAmount.toFixed(2)).toBe("1500.00");
      expect(t.receiverMatch).toBe(true);
    } else {
      expect(t.verifiedAttemptId).toBeNull();
    }
  });

  it("stores provider facts separately from submitted expectations", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("2"), expectedAmount: "200" }),
      meta,
    );
    const t = await db.paymentTransaction.findUnique({ where: { id: r.transactionId } });
    expect(t.expectedAmount.toFixed(2)).toBe("200.00");
    expect(t.actualAmount.toFixed(2)).toBe("199.00");
    expect(t.amountMatch).toBe(false);
  });

  it("not-found and provider errors leave confirmed facts unavailable", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("7") }),
      meta,
    );
    const t = await db.paymentTransaction.findUnique({ where: { id: r.transactionId } });
    expect([t.actualAmount, t.paidAt, t.receiverAccount, t.receiverMatch]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("duplicate prevention", () => {
  it("a verified payment is never re-processed; resubmissions are saved as DUPLICATE", async () => {
    const adapter = countingAdapter();
    const reference = ref("1");
    const first = await submitVerification(
      owner.ctx,
      request({ transactionReference: reference, externalOrderId: "ORD-A" }),
      meta,
    );
    const second = await submitVerification(
      owner.ctx,
      request({ transactionReference: reference, externalOrderId: "ORD-B" }),
      meta,
    );
    expect(first.outcome).toBe("VERIFIED");
    expect(second.outcome).toBe("DUPLICATE");
    expect(second.transactionId).toBe(first.transactionId);
    expect(adapter.calls).toBe(1);
    const t = await db.paymentTransaction.findUnique({ where: { id: first.transactionId } });
    expect(t).toMatchObject({
      status: "VERIFIED",
      attemptCount: 2,
      duplicateAttemptCount: 1,
      externalOrderId: "ORD-A",
    });
  });

  it("references are normalised before duplicate detection", async () => {
    const reference = ref("1");
    await submitVerification(owner.ctx, request({ transactionReference: reference }), meta);
    const again = await submitVerification(
      owner.ctx,
      request({ transactionReference: ` ${reference.toLowerCase()} ` }),
      meta,
    );
    expect(again.outcome).toBe("DUPLICATE");
  });

  it("concurrent submissions of one payment: exactly one is processed", async () => {
    const adapter = countingAdapter({ delayMs: 150 });
    const reference = ref("1");
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        submitVerification(
          owner.ctx,
          request({ transactionReference: reference, externalOrderId: `RACE-${i}` }),
          meta,
        ),
      ),
    );
    expect(results.filter((r) => r.outcome === "VERIFIED")).toHaveLength(1);
    expect(results.filter((r) => r.outcome === "DUPLICATE")).toHaveLength(4);
    expect(adapter.calls).toBe(1);
    expect(
      await db.verificationAttempt.count({ where: { transactionId: results[0].transactionId } }),
    ).toBe(5);
  });

  it("non-verified payments can be resubmitted and are processed again", async () => {
    const reference = ref("4");
    await submitVerification(owner.ctx, request({ transactionReference: reference }), meta);
    const again = await submitVerification(
      owner.ctx,
      request({ transactionReference: reference }),
      meta,
    );
    expect(again.outcome).toBe("PENDING");
  });

  it("a stale processing claim (crashed worker) does not block forever", async () => {
    const reference = ref("1");
    const first = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("4") }),
      meta,
    );
    await db.paymentTransaction.update({
      where: { id: first.transactionId },
      data: { processingLockUntil: new Date(Date.now() + 60_000) },
    });
    const blocked = await recheckTransaction(owner.ctx, first.transactionId, meta);
    expect(blocked.outcome).toBe("DUPLICATE");
    await db.paymentTransaction.update({
      where: { id: first.transactionId },
      data: { processingLockUntil: new Date(Date.now() - 1) },
    });
    expect((await recheckTransaction(owner.ctx, first.transactionId, meta)).outcome).toBe(
      "PENDING",
    );
    expect(reference).toBeDefined();
  });

  it("the same reference in two different businesses is independent", async () => {
    const reference = ref("1");
    const a = await submitVerification(
      owner.ctx,
      request({ transactionReference: reference }),
      meta,
    );
    const b = await submitVerification(
      other.ctx,
      request({ transactionReference: reference, receivingAccountId: otherAccountId }),
      meta,
    );
    expect([a.outcome, b.outcome]).toEqual(["VERIFIED", "VERIFIED"]);
    expect(a.transactionId).not.toBe(b.transactionId);
  });
});

describe("only the provider can verify", () => {
  it("re-check turns a provider error into VERIFIED when the provider later confirms", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("7") }),
      meta,
    );
    expect(r.outcome).toBe("PROVIDER_ERROR");
    countingAdapter({
      impl: {
        verify: (req) =>
          sandboxAdapter.verify({
            ...req,
            transactionReference: `SBX1${req.transactionReference.slice(4)}`,
          }),
      },
    });
    const again = await recheckTransaction(owner.ctx, r.transactionId, meta);
    expect(again.outcome).toBe("VERIFIED");
    const detail = await getTransactionDetail(owner.ctx, r.transactionId);
    expect(detail.attempts.map((a) => [a.source, a.outcome])).toEqual([
      ["RECHECK", "VERIFIED"],
      ["MANUAL", "PROVIDER_ERROR"],
    ]);
    expect(detail.reviewActions[0]).toMatchObject({
      action: "RECHECK",
      actorUserId: owner.ctx.user.id,
    });
    await expect(recheckTransaction(owner.ctx, r.transactionId, meta)).rejects.toMatchObject({
      code: "ALREADY_VERIFIED",
    });
  });

  it("the review API has no verify action", () => {
    for (const action of ["VERIFY", "VERIFIED", "APPROVE", "SET_STATUS"]) {
      expect(reviewActionSchema.safeParse({ action, note: "x" }).success).toBe(false);
    }
  });

  it("review actions never change the payment status", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("2") }),
      meta,
    );
    await reviewTransaction(owner.ctx, r.transactionId, { action: "FLAG" }, meta);
    await reviewTransaction(
      owner.ctx,
      r.transactionId,
      { action: "NOTE", note: "Customer sent a screenshot" },
      meta,
    );
    await reviewTransaction(
      owner.ctx,
      r.transactionId,
      { action: "REJECT", note: "Amount short" },
      meta,
    );
    await reviewTransaction(owner.ctx, r.transactionId, { action: "REOPEN" }, meta);
    await expect(
      reviewTransaction(owner.ctx, r.transactionId, { action: "VERIFY" }, meta),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      reviewTransaction(owner.ctx, r.transactionId, { action: "REOPEN" }, meta),
    ).rejects.toMatchObject({ code: "INVALID_REVIEW_TRANSITION" });
    await expect(
      reviewTransaction(owner.ctx, r.transactionId, { action: "REJECT" }, meta),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const detail = await getTransactionDetail(owner.ctx, r.transactionId);
    expect(detail.status).toBe("MISMATCH");
    expect(detail.reviewActions.map((a) => a.action)).toEqual(["REOPEN", "REJECT", "NOTE", "FLAG"]);
    expect(detail.reviewActions[1]).toMatchObject({
      fromState: "FLAGGED",
      toState: "REJECTED",
      note: "Amount short",
    });
    const audits = await db.auditLog.findMany({
      where: { entityId: r.transactionId, action: { startsWith: "verification.review." } },
    });
    expect(audits).toHaveLength(4);
  });

  it("the database refuses VERIFIED without a provider-confirmed attempt", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("2") }),
      meta,
    );
    await expect(
      db.paymentTransaction.update({
        where: { id: r.transactionId },
        data: { status: "VERIFIED" },
      }),
    ).rejects.toThrow(/provider-confirmed VERIFIED attempt/);
    await expect(
      db.paymentTransaction.update({
        where: { id: r.transactionId },
        data: { status: "VERIFIED", verifiedAttemptId: r.attemptId },
      }),
    ).rejects.toThrow(/provider-confirmed VERIFIED attempt/);
  });

  it("the database refuses to downgrade a verified payment", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("1") }),
      meta,
    );
    await expect(
      db.paymentTransaction.update({ where: { id: r.transactionId }, data: { status: "PENDING" } }),
    ).rejects.toThrow(/cannot change status/);
  });

  it("attempts and review actions are immutable in the database", async () => {
    const r = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("2") }),
      meta,
    );
    await expect(
      db.verificationAttempt.update({ where: { id: r.attemptId }, data: { outcome: "VERIFIED" } }),
    ).rejects.toThrow(/immutable/);
    await expect(db.verificationAttempt.delete({ where: { id: r.attemptId } })).rejects.toThrow(
      /immutable/,
    );
    await reviewTransaction(owner.ctx, r.transactionId, { action: "NOTE", note: "n" }, meta);
    const action = await db.transactionReviewAction.findFirst({
      where: { transactionId: r.transactionId },
    });
    await expect(
      db.transactionReviewAction.update({ where: { id: action.id }, data: { note: "edited" } }),
    ).rejects.toThrow(/append-only/);
    await expect(db.transactionReviewAction.delete({ where: { id: action.id } })).rejects.toThrow(
      /append-only/,
    );
  });
});

// ── RBAC & tenant isolation ────────────────────────────────────────────────

describe("permissions", () => {
  it("viewer can read but not verify, review or export", async () => {
    await expect(submitVerification(viewer.ctx, request(), meta)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    const { items } = await listTransactions(viewer.ctx, parseHistoryFilters({}));
    expect(items.length).toBeGreaterThan(0);
    await expect(
      reviewTransaction(viewer.ctx, items[0].id, { action: "FLAG" }, meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      listTransactionsForExport(viewer.ctx, parseHistoryFilters({})),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("verifier can verify and re-check, but not review or export", async () => {
    const r = await submitVerification(
      verifier.ctx,
      request({ transactionReference: ref("4") }),
      meta,
    );
    expect(r.outcome).toBe("PENDING");
    expect((await recheckTransaction(verifier.ctx, r.transactionId, meta)).outcome).toBe("PENDING");
    await expect(
      reviewTransaction(verifier.ctx, r.transactionId, { action: "FLAG" }, meta),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      listTransactionsForExport(verifier.ctx, parseHistoryFilters({})),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("finance manager can review and export", async () => {
    const r = await submitVerification(
      finance.ctx,
      request({ transactionReference: ref("6") }),
      meta,
    );
    await reviewTransaction(finance.ctx, r.transactionId, { action: "FLAG" }, meta);
    expect(
      (await listTransactionsForExport(finance.ctx, parseHistoryFilters({}))).rows.length,
    ).toBeGreaterThan(0);
  });
});

describe("tenant isolation", () => {
  it("another business cannot read, review, re-check or export your transactions", async () => {
    const mine = await submitVerification(
      owner.ctx,
      request({ transactionReference: ref("4") }),
      meta,
    );
    await expect(getTransactionDetail(other.ctx, mine.transactionId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      reviewTransaction(other.ctx, mine.transactionId, { action: "FLAG" }, meta),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(recheckTransaction(other.ctx, mine.transactionId, meta)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const theirs = await listTransactions(other.ctx, parseHistoryFilters({}));
    expect(theirs.items.some((t) => t.id === mine.transactionId)).toBe(false);
    const exported = await listTransactionsForExport(other.ctx, parseHistoryFilters({}));
    expect(exported.rows.some((t) => t.id === mine.transactionId)).toBe(false);
  });

  it("cannot verify against another business's receiving account", async () => {
    await expect(
      submitVerification(owner.ctx, request({ receivingAccountId: otherAccountId }), meta),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      fieldErrors: { receivingAccountId: expect.any(Array) },
    });
  });

  it("metrics only count the caller's business", async () => {
    const before = await getVerificationMetrics(other.ctx, { environment: "SANDBOX", days: 0 });
    await submitVerification(owner.ctx, request({ transactionReference: ref("1") }), meta);
    const after = await getVerificationMetrics(other.ctx, { environment: "SANDBOX", days: 0 });
    expect(after.total).toBe(before.total);
    expect(after.recent.every((a) => a.transaction)).toBe(true);
  });
});

// ── History, metrics, export ───────────────────────────────────────────────

describe("history, metrics and exports (fresh business)", () => {
  let shop;
  beforeAll(async () => {
    shop = await createOwner({ label: "hist", businessName: "History Shop" });
    const [{ id }] = await listReceivingAccounts(shop.ctx);
    const plan = [
      ["1", "100.00"],
      ["1", "250.50"],
      ["2", "300.00"],
      ["4", "50.00"],
      ["6", "75.00"],
      ["7", "10.00"],
      ...Array.from({ length: 19 }, (_, i) => ["1", `${1000 + i}.00`]),
    ];
    for (const [i, [scenario, amount]] of plan.entries()) {
      await submitVerification(
        shop.ctx,
        request({
          transactionReference: ref(scenario),
          expectedAmount: amount,
          receivingAccountId: id,
          externalOrderId: `SHOP-${i}`,
          customerReference: i === 0 ? '=HYPERLINK("http://evil")' : undefined,
        }),
        meta,
      );
    }
    // one duplicate attempt
    const first = await db.paymentTransaction.findFirst({
      where: { businessId: shop.ctx.business.id, externalOrderId: "SHOP-0" },
    });
    await submitVerification(
      shop.ctx,
      request({
        transactionReference: first.transactionReference,
        receivingAccountId: id,
        externalOrderId: "SHOP-DUP",
      }),
      meta,
    );
  });

  it("paginates 20 per page", async () => {
    const p1 = await listTransactions(shop.ctx, parseHistoryFilters({}));
    const p2 = await listTransactions(shop.ctx, parseHistoryFilters({ page: "2" }));
    expect([p1.total, p1.pages, p1.items.length, p2.items.length]).toEqual([25, 2, 20, 5]);
    expect(new Set([...p1.items, ...p2.items].map((t) => t.id)).size).toBe(25);
    expect((await listTransactions(shop.ctx, parseHistoryFilters({ page: "99" }))).page).toBe(2);
  });

  it("filters by status, search text and review state", async () => {
    expect(
      (await listTransactions(shop.ctx, parseHistoryFilters({ status: "MISMATCH" }))).total,
    ).toBe(1);
    expect(
      (await listTransactions(shop.ctx, parseHistoryFilters({ status: "VERIFIED" }))).total,
    ).toBe(21);
    const byOrder = await listTransactions(shop.ctx, parseHistoryFilters({ q: "shop-4" }));
    expect(byOrder.items.map((t) => t.externalOrderId)).toEqual(["SHOP-4"]);
    expect(
      (await listTransactions(shop.ctx, parseHistoryFilters({ environment: "LIVE" }))).total,
    ).toBe(0);
    expect(
      (
        await listTransactions(
          shop.ctx,
          parseHistoryFilters({ status: "BOGUS", sort: "nope", page: "-3" }),
        )
      ).total,
    ).toBe(25);
  });

  it("sorts by amount", async () => {
    const asc = await listTransactions(shop.ctx, parseHistoryFilters({ sort: "amount_asc" }));
    const desc = await listTransactions(shop.ctx, parseHistoryFilters({ sort: "amount_desc" }));
    expect(asc.items[0].expectedAmount.toFixed(2)).toBe("10.00");
    expect(desc.items[0].expectedAmount.toFixed(2)).toBe("1018.00");
  });

  it("computes metrics from saved attempts", async () => {
    const m = await getVerificationMetrics(shop.ctx, { environment: "SANDBOX", days: 30 });
    expect(m).toMatchObject({ total: 26, successful: 21, failed: 2, pending: 2, duplicates: 1 });
    const total =
      100 + 250.5 + Array.from({ length: 19 }, (_, i) => 1000 + i).reduce((a, b) => a + b, 0);
    expect(m.confirmedValue).toEqual([{ currency: "ETB", amount: total.toFixed(2), payments: 21 }]);
    expect(m.recent).toHaveLength(8);
    expect(m.trend.at(-1).verified).toBe(21);
    const live = await getVerificationMetrics(shop.ctx, { environment: "LIVE", days: 30 });
    expect(live).toMatchObject({ total: 0, otherEnvironmentAttempts: 26 });
  });

  it("CSV export escapes and neutralises spreadsheet formulas", async () => {
    const { rows } = await listTransactionsForExport(
      shop.ctx,
      parseHistoryFilters({ sort: "oldest" }),
    );
    const csv = transactionsToCsv(rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(26);
    expect(lines[0]).toMatch(/^Submitted at \(UTC\),Transaction reference/);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
  });

  it("PDF export produces a valid multi-page document", async () => {
    const { rows, total } = await listTransactionsForExport(shop.ctx, parseHistoryFilters({}));
    const many = Array.from({ length: 3 }, () => rows).flat();
    const bytes = await transactionsToPdf({
      businessName: "History Shop ሻይ",
      generatedBy: "Tester",
      filtersSummary: "none",
      rows: many,
      total,
      truncated: false,
    });
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(2);
    expect(doc.getTitle()).toBe("PaySure transactions - History Shop ??"); // non-Latin-1 replaced safely
  });
});
