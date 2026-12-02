import { Ban, CheckCircle2, Clock, Eye, FileX2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const RECEIPT_STATUS_META = {
  PROCESSING: { label: "Processing", variant: "secondary", icon: Clock },
  NEEDS_REVIEW: { label: "Needs review", variant: "warning", icon: Eye },
  READY: { label: "Ready to verify", variant: "brand", icon: CheckCircle2 },
  SUBMITTED: { label: "Submitted", variant: "secondary", icon: Send },
  DISMISSED: { label: "Dismissed", variant: "outline", icon: Ban },
  REJECTED: { label: "File rejected", variant: "destructive", icon: FileX2 },
};

export function ReceiptStatusBadge({ status }) {
  const meta = RECEIPT_STATUS_META[status];
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <Badge variant={meta.variant}>
      <Icon aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}

/**
 * OCR confidence — how sure the text recogniser is that it READ the value
 * correctly. Deliberately styled differently from verification status.
 */
export function ConfidenceMeter({ value, threshold = 0.8, className }) {
  if (value === null || value === undefined)
    return <span className="text-muted-foreground text-xs">—</span>;
  const pct = Math.round(value * 100);
  const tone = value >= threshold ? "bg-navy-800" : value >= 0.5 ? "bg-warning" : "bg-destructive";
  return (
    <span
      className={cn("inline-flex items-center gap-2", className)}
      title={`OCR confidence ${pct}% — not proof of payment`}
    >
      <span className="bg-muted h-1.5 w-14 overflow-hidden rounded-full" aria-hidden="true">
        <span className={cn("block h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
      </span>
      <span className="text-muted-foreground font-mono text-xs tabular-nums">
        <span className="sr-only">OCR confidence </span>
        {pct}%
      </span>
    </span>
  );
}
