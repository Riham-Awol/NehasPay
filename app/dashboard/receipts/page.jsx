import { Eye, Upload } from "lucide-react";
import Link from "next/link";
import { ReceiptList } from "@/components/receipts/receipt-list";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { RECEIPT_STATUSES, listReceipts } from "@/services/receipt.service";
import { RECEIPT_STATUS_META } from "@/components/receipts/receipt-badges";

export const metadata = { title: "Receipts" };

export default async function ReceiptsPage({ searchParams }) {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_READ)) return <ForbiddenState />;
  const params = await searchParams;
  const status = RECEIPT_STATUSES.includes(params.status) ? params.status : undefined;
  const page = Math.max(1, Number(params.page) || 1);
  const { items, total, pages, counts } = await listReceipts(ctx, { status, page });
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const canUpload = hasPermission(ctx, P.RECEIPTS_UPLOAD);
  const tabs = [
    [undefined, "All", all],
    ...RECEIPT_STATUSES.map((s) => [s, RECEIPT_STATUS_META[s].label, counts[s] ?? 0]),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receipts"
        description="Uploaded receipts, what OCR read from them, and their provider verification results."
        actions={
          <>
            {hasPermission(ctx, P.VERIFICATIONS_REVIEW) && (
              <Button variant="outline" asChild>
                <Link href="/dashboard/receipts/review">
                  <Eye /> Review queue ({counts.NEEDS_REVIEW ?? 0})
                </Link>
              </Button>
            )}
            {canUpload && (
              <Button variant="brand" asChild>
                <Link href="/dashboard/receipts/upload">
                  <Upload /> Upload receipt
                </Link>
              </Button>
            )}
          </>
        }
      />
      <nav aria-label="Filter by status" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1 whitespace-nowrap">
          {tabs.map(([value, label, count]) => (
            <li key={label}>
              <Link
                href={value ? `/dashboard/receipts?status=${value}` : "/dashboard/receipts"}
                aria-current={status === value ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
                  status === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {label} <span className="tabular-nums opacity-70">{count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {items.length === 0 ? (
        <EmptyState
          icon={Upload}
          title={status ? "No receipts with this status" : "No receipts yet"}
          description="Upload a payment receipt to read its details and verify the payment with the provider."
          action={
            canUpload && !status ? (
              <Button variant="brand" asChild>
                <Link href="/dashboard/receipts/upload">
                  <Upload /> Upload receipt
                </Link>
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {total} receipt{total === 1 ? "" : "s"} · page {page} of {pages}
          </p>
          <ReceiptList items={items} showReasons />
          {pages > 1 && (
            <nav aria-label="Pagination" className="flex justify-between">
              {page > 1 ? (
                <Button variant="outline" size="sm" asChild>
                  <Link
                    href={`/dashboard/receipts?${new URLSearchParams({ ...(status ? { status } : {}), page: page - 1 })}`}
                  >
                    Previous
                  </Link>
                </Button>
              ) : (
                <span />
              )}
              {page < pages && (
                <Button variant="outline" size="sm" asChild>
                  <Link
                    href={`/dashboard/receipts?${new URLSearchParams({ ...(status ? { status } : {}), page: page + 1 })}`}
                  >
                    Next
                  </Link>
                </Button>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
