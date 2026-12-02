import { NextResponse } from "next/server";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { withApiPermission } from "@/lib/auth/rbac";
import { getRequestMeta } from "@/lib/security/request";
import { enforceRateLimits } from "@/lib/security/rate-limit";
import { transactionsToCsv } from "@/lib/export/csv";
import { transactionsToPdf } from "@/lib/export/pdf";
import { parseHistoryFilters } from "@/lib/validation/verification";
import { recordAudit } from "@/services/audit.service";
import { listTransactionsForExport } from "@/services/transactions.service";

export const dynamic = "force-dynamic";

function describeFilters(f) {
  const parts = [];
  if (f.q) parts.push(`search "${f.q}"`);
  if (f.status) parts.push(`status ${f.status}`);
  if (f.provider) parts.push(`provider ${f.provider}`);
  if (f.environment) parts.push(f.environment.toLowerCase());
  if (f.review) parts.push(`review ${f.review}`);
  if (f.from || f.to) parts.push(`${f.from ?? "…"} to ${f.to ?? "…"}`);
  return parts.length ? parts.join(", ") : "none";
}

/**
 * GET /api/verifications/export?format=csv|pdf&<history filters>
 * Session-authenticated; requires verifications:export. Scoped to the active business.
 */
export const GET = withApiPermission(PERMISSIONS.VERIFICATIONS_EXPORT, async (request, ctx) => {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  await enforceRateLimits([
    { key: `export:user:${ctx.user.id}`, limit: 20, windowSeconds: 10 * 60 },
  ]);
  const filters = parseHistoryFilters(Object.fromEntries(url.searchParams));
  const { rows, total, truncated } = await listTransactionsForExport(ctx, filters);

  await recordAudit({
    businessId: ctx.business.id,
    actorUserId: ctx.user.id,
    action: "verifications.exported",
    metadata: { format, rows: rows.length, total, filters: describeFilters(filters) },
    meta: getRequestMeta(request.headers),
  });

  const stamp = new Date().toISOString().slice(0, 10);
  const name = `paysure-transactions-${stamp}.${format}`;
  const headers = {
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "no-store",
    "X-Export-Total": String(total),
    "X-Export-Truncated": String(truncated),
  };
  if (format === "pdf") {
    const bytes = await transactionsToPdf({
      businessName: ctx.business.name,
      generatedBy: ctx.user.name,
      filtersSummary: describeFilters(filters),
      rows: rows.slice(0, 1000),
      total,
      truncated: truncated || rows.length > 1000,
    });
    return new NextResponse(bytes, { headers: { ...headers, "Content-Type": "application/pdf" } });
  }
  return new NextResponse(transactionsToCsv(rows), {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
  });
});
