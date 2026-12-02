import "server-only";
import { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/db/tenant";
import { assertPermission } from "@/lib/auth/guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { AppError, NotFoundError, ValidationError, parseOrThrow } from "@/lib/errors";
import { enforceRateLimits } from "@/lib/security/rate-limit";
import { reviewActionSchema, validateVerificationRequest } from "@/lib/validation/verification";
import { idSchema } from "@/lib/validation/team";
import { recordAudit } from "./audit.service";
import { callProvider, getAvailableProvider, listAvailableProviders } from "./providers";
import { evaluateProviderResult } from "./verification/evaluate";

/**
 * Verification workflow.
 *
 * Business rules enforced here (and backed by database triggers):
 *  • Every attempt is saved as an immutable VerificationAttempt — including
 *    duplicates, provider errors and not-found results.
 *  • A payment is identified by (business, provider, transaction reference).
 *    Once VERIFIED, further submissions are recorded as DUPLICATE and never
 *    reach the provider; concurrent submissions are serialised by a
 *    short-lived processing claim, so only one is processed.
 *  • Only a provider-confirmed evaluation can set VERIFIED. Manual review can
 *    annotate, flag, reject or trigger a re-check — never verify.
 *  • All data access is scoped to ctx.business via the tenant client.
 */

export const PROCESSING_LOCK_MS = 60_000;

const LIMITS = {
  perUser: { limit: 60, windowSeconds: 60 },
  perBusiness: { limit: 1000, windowSeconds: 60 * 60 },
};

function snapshotOf(expected) {
  return {
    expectedAmount: expected.expectedAmount,
    currency: expected.currency,
    expectedReceiverAccount: expected.expectedReceiverAccount,
    externalOrderId: expected.externalOrderId ?? null,
    customerReference: expected.customerReference ?? null,
  };
}

async function recordDuplicate(scoped, ctx, transaction, expected, source, reason) {
  return scoped.$transaction(async (tx) => {
    const attempt = await tx.verificationAttempt.create({
      data: {
        transactionId: transaction.id,
        submittedById: ctx.user.id,
        source,
        outcome: "DUPLICATE",
        reason,
        ...snapshotOf(expected),
      },
    });
    await tx.paymentTransaction.update({
      where: { id: transaction.id },
      data: { attemptCount: { increment: 1 }, duplicateAttemptCount: { increment: 1 } },
    });
    return { transactionId: transaction.id, attemptId: attempt.id, outcome: "DUPLICATE" };
  });
}

/**
 * Core pipeline shared by manual submissions and re-checks.
 * @param {object} expected { expectedAmount, currency, expectedReceiverAccount, receivingAccountId?, externalOrderId?, customerReference? }
 */
async function processVerification(ctx, { provider, transactionReference, expected, source }) {
  const scoped = tenantDb(ctx.business.id);
  const key = {
    businessId_providerCode_transactionReference: {
      businessId: ctx.business.id,
      providerCode: provider.code,
      transactionReference,
    },
  };

  // 1. Find or create the payment record (unique per business/provider/reference).
  let transaction = await scoped.paymentTransaction.findUnique({ where: key });
  if (!transaction) {
    try {
      transaction = await scoped.paymentTransaction.create({
        data: {
          providerCode: provider.code,
          environment: provider.environment,
          transactionReference,
          status: "PENDING",
          expectedReceivingAccountId: expected.receivingAccountId ?? null,
          ...snapshotOf(expected),
        },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"))
        throw error;
      transaction = await scoped.paymentTransaction.findUnique({ where: key }); // lost a creation race
    }
  }

  // 2. Already verified → duplicate, never re-processed.
  if (transaction.status === "VERIFIED") {
    return recordDuplicate(
      scoped,
      ctx,
      transaction,
      expected,
      source,
      "Already verified — this payment was not processed again.",
    );
  }

  // 3. Claim the transaction so concurrent submissions can't both be processed.
  const now = new Date();
  const claim = await scoped.paymentTransaction.updateMany({
    where: {
      id: transaction.id,
      status: { not: "VERIFIED" },
      OR: [{ processingLockUntil: null }, { processingLockUntil: { lt: now } }],
    },
    data: {
      processingLockUntil: new Date(now.getTime() + PROCESSING_LOCK_MS),
      ...(source === "RECHECK"
        ? {}
        : {
            expectedReceivingAccountId: expected.receivingAccountId ?? null,
            ...snapshotOf(expected),
          }),
    },
  });
  if (claim.count === 0) {
    const current = await scoped.paymentTransaction.findUnique({ where: { id: transaction.id } });
    const reason =
      current.status === "VERIFIED"
        ? "Already verified — this payment was not processed again."
        : "This payment is already being verified — this submission was not processed.";
    return recordDuplicate(scoped, ctx, current, expected, source, reason);
  }

  // 4. Ask the provider (outside any DB transaction) and evaluate.
  let released = false;
  try {
    const { result, latencyMs } = await callProvider(provider.code, {
      transactionReference,
      expectedAmount: expected.expectedAmount,
      currency: expected.currency,
      expectedReceiverAccount: expected.expectedReceiverAccount,
    });
    const evaluation = evaluateProviderResult(result, expected);
    const f = evaluation.facts;

    // 5. Persist the immutable attempt and the derived transaction state atomically.
    const saved = await scoped.$transaction(async (tx) => {
      const attempt = await tx.verificationAttempt.create({
        data: {
          transactionId: transaction.id,
          submittedById: ctx.user.id,
          source,
          outcome: evaluation.outcome,
          reason: evaluation.reason,
          ...snapshotOf(expected),
          providerStatus: f.providerStatus ?? null,
          actualAmount: f.amount ?? null,
          actualCurrency: f.currency ?? null,
          paidAt: f.paidAt ?? null,
          receiverAccount: f.receiverAccount ?? null,
          providerEvidenceRef: f.evidenceRef ?? null,
          providerErrorCode: evaluation.errorCode ?? null,
          providerLatencyMs: latencyMs,
          checks: evaluation.checks ?? undefined,
        },
      });
      const verified = evaluation.outcome === "VERIFIED";
      await tx.paymentTransaction.update({
        where: { id: transaction.id },
        data: {
          status: evaluation.outcome,
          providerStatus: f.providerStatus ?? null,
          actualAmount: f.amount ?? null,
          actualCurrency: f.currency ?? null,
          paidAt: f.paidAt ?? null,
          receiverAccount: f.receiverAccount ?? null,
          receiverName: f.receiverName ?? null,
          payerName: f.payerName ?? null,
          providerEvidenceRef: f.evidenceRef ?? null,
          amountMatch: evaluation.checks?.amount.match ?? null,
          currencyMatch: evaluation.checks?.currency.match ?? null,
          receiverMatch: evaluation.checks?.receiver.match ?? null,
          ...(verified ? { verifiedAttemptId: attempt.id, verifiedAt: attempt.createdAt } : {}),
          attemptCount: { increment: 1 },
          lastCheckedAt: attempt.createdAt,
          processingLockUntil: null,
        },
      });
      return { transactionId: transaction.id, attemptId: attempt.id, outcome: evaluation.outcome };
    });
    released = true;
    return saved;
  } finally {
    if (!released) {
      await scoped.paymentTransaction
        .updateMany({ where: { id: transaction.id }, data: { processingLockUntil: null } })
        .catch(() => {});
    }
  }
}

async function loadReceivingAccounts(ctx) {
  return tenantDb(ctx.business.id).receivingAccount.findMany({
    select: { id: true, type: true, accountNumber: true, accountName: true, providerName: true },
  });
}

/** Data the verification form needs (providers + receiving accounts). */
export async function getVerificationFormOptions(ctx) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE);
  return {
    providers: listAvailableProviders(),
    receivingAccounts: await loadReceivingAccounts(ctx),
  };
}

/** Manual verification submitted from the dashboard. */
/**
 * @param {{ source?: "MANUAL" | "RECEIPT" }} [options] where the request came from
 */
export async function submitVerification(ctx, input, meta, { source = "MANUAL" } = {}) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE);
  await enforceRateLimits([
    { key: `verify:user:${ctx.user.id}`, ...LIMITS.perUser },
    { key: `verify:business:${ctx.business.id}`, ...LIMITS.perBusiness },
  ]);
  const receivingAccounts = await loadReceivingAccounts(ctx);
  const validation = validateVerificationRequest(input, {
    providers: listAvailableProviders(),
    receivingAccounts,
  });
  if (!validation.success) throw new ValidationError(validation.fieldErrors);
  const data = validation.data;
  const provider = getAvailableProvider(data.providerCode);
  const account = receivingAccounts.find((a) => a.id === data.receivingAccountId);

  const result = await processVerification(ctx, {
    provider,
    transactionReference: data.transactionReference,
    source,
    expected: {
      expectedAmount: data.expectedAmount,
      currency: data.currency,
      expectedReceiverAccount: account.accountNumber,
      receivingAccountId: account.id,
      externalOrderId: data.externalOrderId,
      customerReference: data.customerReference,
    },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "verification.submitted",
    entityType: "PaymentTransaction",
    entityId: result.transactionId,
    metadata: {
      outcome: result.outcome,
      provider: provider.code,
      attemptId: result.attemptId,
      source,
    },
    meta,
  });
  return result;
}

async function getScopedTransaction(ctx, transactionId) {
  const id = parseOrThrow(idSchema, transactionId);
  const transaction = await tenantDb(ctx.business.id).paymentTransaction.findUnique({
    where: { id },
  });
  if (!transaction) throw new NotFoundError("Transaction not found.");
  return transaction;
}

/** Re-asks the provider about a non-verified transaction (logged as a review action). */
export async function recheckTransaction(ctx, transactionId, meta) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE);
  await enforceRateLimits([{ key: `verify:user:${ctx.user.id}`, ...LIMITS.perUser }]);
  const transaction = await getScopedTransaction(ctx, transactionId);
  if (transaction.status === "VERIFIED") {
    throw new AppError("This payment is already verified.", {
      code: "ALREADY_VERIFIED",
      status: 409,
    });
  }
  const provider = getAvailableProvider(transaction.providerCode);
  if (!provider)
    throw new AppError("This provider is not available right now.", {
      code: "PROVIDER_UNAVAILABLE",
      status: 409,
    });

  const result = await processVerification(ctx, {
    provider,
    transactionReference: transaction.transactionReference,
    source: "RECHECK",
    expected: {
      expectedAmount: transaction.expectedAmount.toFixed(2),
      currency: transaction.currency,
      expectedReceiverAccount: transaction.expectedReceiverAccount,
      receivingAccountId: transaction.expectedReceivingAccountId,
      externalOrderId: transaction.externalOrderId,
      customerReference: transaction.customerReference,
    },
  });
  await tenantDb(ctx.business.id).transactionReviewAction.create({
    data: {
      transactionId: transaction.id,
      actorUserId: ctx.user.id,
      action: "RECHECK",
      note: `Re-check result: ${result.outcome}`,
      fromState: transaction.reviewState,
      toState: transaction.reviewState,
    },
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "verification.rechecked",
    entityType: "PaymentTransaction",
    entityId: transaction.id,
    metadata: { outcome: result.outcome, attemptId: result.attemptId },
    meta,
  });
  return result;
}

const TRANSITIONS = {
  NOTE: (s) => s,
  FLAG: (s) => (s === "NONE" ? "FLAGGED" : null),
  UNFLAG: (s) => (s === "FLAGGED" ? "NONE" : null),
  REJECT: (s) => (s === "REJECTED" ? null : "REJECTED"),
  REOPEN: (s) => (s === "REJECTED" ? "NONE" : null),
};

/**
 * Manual review. Changes only the review state (a business decision layered
 * on top of the provider's facts) and always writes an append-only log entry.
 * There is no action that can set a payment to VERIFIED.
 */
export async function reviewTransaction(ctx, transactionId, input, meta) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_REVIEW);
  const { action, note } = parseOrThrow(reviewActionSchema, input);
  const transaction = await getScopedTransaction(ctx, transactionId);
  const fromState = transaction.reviewState;
  const toState = TRANSITIONS[action](fromState);
  if (toState === null) {
    throw new AppError(
      `Can't ${action.toLowerCase()} a transaction in review state ${fromState.toLowerCase()}.`,
      {
        code: "INVALID_REVIEW_TRANSITION",
        status: 409,
      },
    );
  }

  const scoped = tenantDb(ctx.business.id);
  await scoped.$transaction(async (tx) => {
    if (toState !== fromState) {
      const { count } = await tx.paymentTransaction.updateMany({
        where: { id: transaction.id, reviewState: fromState },
        data: { reviewState: toState },
      });
      if (count !== 1)
        throw new AppError(
          "This transaction was just changed by someone else. Reload and try again.",
          { code: "CONFLICT", status: 409 },
        );
    }
    await tx.transactionReviewAction.create({
      data: {
        transactionId: transaction.id,
        actorUserId: ctx.user.id,
        action,
        note: note ?? null,
        fromState,
        toState,
      },
    });
  });
  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: `verification.review.${action.toLowerCase()}`,
    entityType: "PaymentTransaction",
    entityId: transaction.id,
    metadata: { fromState, toState },
    meta,
  });
  return { reviewState: toState };
}
