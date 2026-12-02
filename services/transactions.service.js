import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { tenantDb } from "@/lib/db/tenant";
import { assertPermission } from "@/lib/auth/guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { NotFoundError, parseOrThrow } from "@/lib/errors";
import { PAGE_SIZE } from "@/lib/validation/verification";
import { idSchema } from "@/lib/validation/team";

/** Read side of verification: history, detail, metrics and export rows. */

export const FAILED_OUTCOMES = ["MISMATCH", "NOT_FOUND", "FAILED"];
export const PENDING_OUTCOMES = ["PENDING", "PROVIDER_ERROR"];
export const EXPORT_LIMIT = 5000;

const ORDER_BY = {
  newest: [{ createdAt: "desc" }, { id: "desc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  amount_desc: [{ expectedAmount: "desc" }, { createdAt: "desc" }],
  amount_asc: [{ expectedAmount: "asc" }, { createdAt: "desc" }],
  status: [{ status: "asc" }, { createdAt: "desc" }],
};

function whereFromFilters(f) {
  const where = {};
  if (f.q) {
    where.OR = [
      { transactionReference: { contains: f.q, mode: "insensitive" } },
      { externalOrderId: { contains: f.q, mode: "insensitive" } },
      { customerReference: { contains: f.q, mode: "insensitive" } },
    ];
  }
  if (f.status) where.status = f.status;
  if (f.provider) where.providerCode = f.provider;
  if (f.environment) where.environment = f.environment;
  if (f.review) where.reviewState = f.review;
  if (f.from || f.to) {
    where.createdAt = {};
    if (f.from) where.createdAt.gte = new Date(`${f.from}T00:00:00.000Z`);
    if (f.to)
      where.createdAt.lt = new Date(new Date(`${f.to}T00:00:00.000Z`).getTime() + 86_400_000);
  }
  return where;
}

const LIST_SELECT = {
  id: true,
  providerCode: true,
  environment: true,
  transactionReference: true,
  status: true,
  reviewState: true,
  expectedAmount: true,
  actualAmount: true,
  currency: true,
  externalOrderId: true,
  customerReference: true,
  attemptCount: true,
  duplicateAttemptCount: true,
  paidAt: true,
  verifiedAt: true,
  createdAt: true,
  lastCheckedAt: true,
};

/** @param {ReturnType<import("@/lib/validation/verification").parseHistoryFilters>} filters */
export async function listTransactions(ctx, filters) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const scoped = tenantDb(ctx.business.id);
  const where = whereFromFilters(filters);
  const total = await scoped.paymentTransaction.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pages);
  const items = await scoped.paymentTransaction.findMany({
    where,
    orderBy: ORDER_BY[filters.sort] ?? ORDER_BY.newest,
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: LIST_SELECT,
  });
  return { items, total, page, pages, pageSize: PAGE_SIZE };
}

export async function getTransactionDetail(ctx, transactionId) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const id = parseOrThrow(idSchema, transactionId);
  const transaction = await tenantDb(ctx.business.id).paymentTransaction.findUnique({
    where: { id },
    include: {
      expectedReceivingAccount: {
        select: { id: true, providerName: true, accountName: true, type: true },
      },
      attempts: {
        orderBy: { createdAt: "desc" },
        include: { submittedBy: { select: { name: true } } },
      },
      reviewActions: {
        orderBy: { createdAt: "desc" },
        include: { actor: { select: { name: true } } },
      },
    },
  });
  if (!transaction) throw new NotFoundError("Transaction not found.");
  return transaction;
}

/** Export rows (same filters as history, capped). */
export async function listTransactionsForExport(ctx, filters) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_EXPORT);
  const where = whereFromFilters(filters);
  const scoped = tenantDb(ctx.business.id);
  const [total, rows] = await Promise.all([
    scoped.paymentTransaction.count({ where }),
    scoped.paymentTransaction.findMany({
      where,
      orderBy: ORDER_BY[filters.sort] ?? ORDER_BY.newest,
      take: EXPORT_LIMIT,
      select: {
        ...LIST_SELECT,
        expectedReceiverAccount: true,
        receiverAccount: true,
        amountMatch: true,
        currencyMatch: true,
        receiverMatch: true,
        actualCurrency: true,
        providerEvidenceRef: true,
      },
    }),
  ]);
  return { rows, total, truncated: total > rows.length };
}

export const METRIC_PERIODS = {
  7: "Last 7 days",
  30: "Last 30 days",
  90: "Last 90 days",
  0: "All time",
};

/**
 * Dashboard metrics for one environment (LIVE or SANDBOX) and period.
 * Counts are of verification attempts (every attempt is saved); the
 * confirmed value sums provider-confirmed amounts of VERIFIED payments.
 */
export async function getVerificationMetrics(ctx, { environment = "LIVE", days = 30 } = {}) {
  assertPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const scoped = tenantDb(ctx.business.id);
  const since = days > 0 ? new Date(Date.now() - days * 86_400_000) : null;
  const attemptWhere = {
    transaction: { environment },
    ...(since ? { createdAt: { gte: since } } : {}),
  };

  const [byOutcome, confirmed, recent, otherEnvCount] = await Promise.all([
    scoped.verificationAttempt.groupBy({
      by: ["outcome"],
      where: attemptWhere,
      _count: { _all: true },
    }),
    scoped.paymentTransaction.groupBy({
      by: ["actualCurrency"],
      where: { status: "VERIFIED", environment, ...(since ? { verifiedAt: { gte: since } } : {}) },
      _sum: { actualAmount: true },
      _count: { _all: true },
    }),
    scoped.verificationAttempt.findMany({
      where: { transaction: { environment } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        outcome: true,
        source: true,
        createdAt: true,
        expectedAmount: true,
        currency: true,
        submittedBy: { select: { name: true } },
        transaction: { select: { id: true, transactionReference: true, providerCode: true } },
      },
    }),
    scoped.verificationAttempt.count({
      where: { transaction: { environment: environment === "LIVE" ? "SANDBOX" : "LIVE" } },
    }),
  ]);

  const count = (outcomes) =>
    byOutcome.filter((r) => outcomes.includes(r.outcome)).reduce((n, r) => n + r._count._all, 0);

  // Daily trend. Raw SQL for date bucketing — business_id is bound explicitly.
  const trendDays = days > 0 ? days : 90;
  const trendRows = await db.$queryRaw`
    SELECT to_char(date_trunc('day', a.created_at), 'YYYY-MM-DD') AS day,
           COUNT(*) FILTER (WHERE a.outcome = 'VERIFIED')::int AS verified,
           COUNT(*) FILTER (WHERE a.outcome IN ('MISMATCH','NOT_FOUND','FAILED'))::int AS failed
    FROM verification_attempts a
    JOIN payment_transactions t ON t.id = a.transaction_id AND t.business_id = a.business_id
    WHERE a.business_id = ${ctx.business.id}
      AND t.environment = ${environment}::"ProviderEnvironment"
      AND a.created_at >= ${new Date(Date.now() - trendDays * 86_400_000)}
    GROUP BY 1 ORDER BY 1`;
  const byDay = new Map(trendRows.map((r) => [r.day, r]));
  const trend = [];
  for (let i = trendDays - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const row = byDay.get(d);
    trend.push({ date: d.slice(5), verified: row?.verified ?? 0, failed: row?.failed ?? 0 });
  }

  return {
    environment,
    days,
    total: count(["VERIFIED", ...FAILED_OUTCOMES, ...PENDING_OUTCOMES, "DUPLICATE"]),
    successful: count(["VERIFIED"]),
    failed: count(FAILED_OUTCOMES),
    pending: count(PENDING_OUTCOMES),
    duplicates: count(["DUPLICATE"]),
    confirmedValue: confirmed
      .filter((r) => r.actualCurrency)
      .map((r) => ({
        currency: r.actualCurrency,
        amount: (r._sum.actualAmount ?? new Prisma.Decimal(0)).toFixed(2),
        payments: r._count._all,
      }))
      .sort((a, b) =>
        a.currency === ctx.business.currency
          ? -1
          : b.currency === ctx.business.currency
            ? 1
            : a.currency.localeCompare(b.currency),
      ),
    recent,
    trend: trend.some((t) => t.verified || t.failed) ? trend : [],
    otherEnvironmentAttempts: otherEnvCount,
  };
}
