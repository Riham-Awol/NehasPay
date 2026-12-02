import { FileText, ImageIcon } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/verification/badges";
import { formatDate } from "@/lib/utils";
import { effectiveFields } from "@/services/receipts/extract";
import { ConfidenceMeter, ReceiptStatusBadge } from "./receipt-badges";

/** Receipt rows — cards that work on both mobile and desktop. */
export function ReceiptList({ items, showReasons = false }) {
  return (
    <ul className="bg-card divide-y rounded-xl border">
      {items.map((r) => {
        const f = effectiveFields(r.extracted, r.corrections);
        const Icon = r.mimeType === "application/pdf" ? FileText : ImageIcon;
        return (
          <li key={r.id}>
            <Link
              href={`/dashboard/receipts/${r.id}`}
              className="hover:bg-muted/40 flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="bg-brand-soft text-brand flex size-9 shrink-0 items-center justify-center rounded-md">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.originalFilename}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {formatDate(r.createdAt, { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {r.uploadedBy?.name ?? "Former member"}
                  </p>
                  {f.transactionReference?.value && (
                    <p className="mt-0.5 truncate font-mono text-xs">
                      {f.transactionReference.value}
                      {f.amount?.value && (
                        <span className="text-muted-foreground font-sans">
                          {" "}
                          · {f.currency?.value ?? ""} {f.amount.value}
                        </span>
                      )}
                    </p>
                  )}
                  {showReasons && r.reviewReasons?.length > 0 && (
                    <p className="text-warning-foreground mt-1 text-xs">{r.reviewReasons[0]}</p>
                  )}
                  {r.status === "REJECTED" && r.rejectionReason && (
                    <p className="text-destructive mt-1 text-xs">{r.rejectionReason}</p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {r.ocrConfidence != null && <ConfidenceMeter value={r.ocrConfidence} />}
                <ReceiptStatusBadge status={r.status} />
                {r.attempt && <StatusBadge status={r.attempt.outcome} />}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
