import { CheckCircle2 } from "lucide-react";
import { ReceiptList } from "@/components/receipts/receipt-list";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { listReceipts } from "@/services/receipt.service";

export const metadata = { title: "Receipt review queue" };

export default async function ReviewQueuePage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_REVIEW)) return <ForbiddenState />;
  const { items, total } = await listReceipts(ctx, { status: "NEEDS_REVIEW", pageSize: 100 });
  return (
    <div className="space-y-6">
      <PageHeader
        title="Review queue"
        description="Receipts that were unreadable, uncertain, incomplete, duplicated or from providers that can't be verified yet. Correct and submit them, or dismiss them."
      />
      {total === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Nothing to review"
          description="Receipts that need a person will appear here."
        />
      ) : (
        <>
          <p className="text-muted-foreground text-sm">
            {total} receipt{total === 1 ? "" : "s"} waiting
            {total > 100 ? " (showing the latest 100)" : ""}
          </p>
          <ReceiptList items={items} showReasons />
        </>
      )}
    </div>
  );
}
