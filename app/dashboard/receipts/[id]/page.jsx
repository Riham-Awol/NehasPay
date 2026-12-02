import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  FileX2,
  Info,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InlineAction } from "@/components/forms/inline-action";
import { CorrectionForm } from "@/components/receipts/correction-form";
import { DismissForm } from "@/components/receipts/dismiss-form";
import { ConfidenceMeter, ReceiptStatusBadge } from "@/components/receipts/receipt-badges";
import { SubmitReceiptForm } from "@/components/receipts/submit-receipt-form";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EnvironmentBadge, OUTCOME_ICONS, StatusBadge } from "@/components/verification/badges";
import { reprocessReceiptAction } from "@/lib/actions/receipt.actions";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { PROVIDER_CATALOGUE } from "@/lib/providers/catalogue";
import { cn, formatDate } from "@/lib/utils";
import { OUTCOME_META } from "@/lib/verification/status";
import { maskAccountNumber } from "@/services/business.service";
import { getReceipt } from "@/services/receipt.service";
import {
  CONFIDENCE_THRESHOLD,
  FORMAT_VALIDATED_REFERENCE_THRESHOLD,
  effectiveFields,
} from "@/services/receipts/extract";
import { getVerificationFormOptions } from "@/services/verification.service";

export const metadata = { title: "Receipt" };

const fmt = (d) => formatDate(d, { dateStyle: "medium", timeStyle: "short" });

const EVENT_LABELS = {
  UPLOADED: "Uploaded",
  FILE_REJECTED: "File rejected",
  SCAN_PASSED: "Malware scan passed",
  SCAN_FAILED: "Malware scan failed",
  OCR_COMPLETED: "Text recognised",
  OCR_FAILED: "Text recognition failed",
  FIELD_CORRECTED: "Field corrected",
  SUBMITTED: "Submitted to provider",
  DISMISSED: "Dismissed",
  REPROCESSED: "Re-processed",
  FILE_PURGED: "File deleted (retention)",
};

function eventDetail(e) {
  const d = e.detail ?? {};
  if (e.type === "FIELD_CORRECTED") return `${d.field}: ${d.from ?? "—"} → ${d.to ?? "—"}`;
  if (e.type === "OCR_COMPLETED") return `${d.engine} · ${d.confidence}% confidence`;
  if (e.type === "SUBMITTED")
    return `Provider result: ${OUTCOME_META[d.outcome]?.label ?? d.outcome}`;
  if (e.type === "DISMISSED") return d.reason;
  if (e.type === "FILE_REJECTED" || e.type === "SCAN_FAILED") return d.reason;
  if (e.type === "SCAN_PASSED") return d.engine;
  return null;
}

export default async function ReceiptPage({ params }) {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_READ)) return <ForbiddenState />;
  const { id } = await params;
  let r;
  try {
    r = await getReceipt(ctx, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const fields = effectiveFields(r.extracted, r.corrections);
  const uncertain = Object.entries(fields)
    .filter(
      ([k, f]) =>
        f &&
        f.source === "ocr" &&
        f.confidence <
          (k === "transactionReference" && !f.note
            ? FORMAT_VALIDATED_REFERENCE_THRESHOLD
            : CONFIDENCE_THRESHOLD),
    )
    .map(([k]) => k);
  const open = ["NEEDS_REVIEW", "READY"].includes(r.status);
  const canUpload = hasPermission(ctx, P.RECEIPTS_UPLOAD);
  const canReview = hasPermission(ctx, P.VERIFICATIONS_REVIEW);
  const canSubmit = open && canUpload && hasPermission(ctx, P.VERIFICATIONS_CREATE);
  const accounts = canSubmit ? (await getVerificationFormOptions(ctx)).receivingAccounts : [];
  const outcome = r.attempt?.outcome;
  const OutcomeIcon = outcome ? OUTCOME_ICONS[outcome] : null;

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
          <Link href="/dashboard/receipts">
            <ArrowLeft /> Receipts
          </Link>
        </Button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-navy-950 min-w-0 truncate text-xl font-semibold tracking-tight sm:text-2xl">
            {r.originalFilename}
          </h1>
          <div className="flex flex-wrap gap-2">
            <ReceiptStatusBadge status={r.status} />
            {outcome && <StatusBadge status={outcome} />}
          </div>
        </div>
        <p className="text-muted-foreground mt-1 text-sm">
          Uploaded {fmt(r.createdAt)} by {r.uploadedBy?.name ?? "a former member"} ·{" "}
          {r.mimeType ?? "unknown type"} · {(r.sizeBytes / 1024).toFixed(0)} KB
        </p>
      </div>

      <div className="border-brand/20 bg-brand-soft/50 text-navy-900 flex items-start gap-3 rounded-lg border p-4 text-sm">
        <Info className="text-brand mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>A receipt is not proof of payment.</strong> OCR only reads what the image says —
          receipts can be edited or reused. A payment counts as verified only when the provider
          confirms it.
        </p>
      </div>

      {r.status === "REJECTED" && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-3 rounded-lg border p-4 text-sm"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>File rejected.</strong> {r.rejectionReason} The file was not stored.
          </p>
        </div>
      )}
      {r.status === "NEEDS_REVIEW" && r.reviewReasons.length > 0 && (
        <div
          role="status"
          className="border-warning/40 bg-warning/10 text-warning-foreground rounded-lg border p-4 text-sm"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" aria-hidden="true" /> Needs review
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {r.reviewReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Receipt preview" className="space-y-3">
          {r.fileDeletedAt ? (
            <div className="bg-surface text-muted-foreground flex aspect-[3/4] flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm">
              <FileX2 className="mb-2 size-8" aria-hidden="true" />
              The file was deleted on {formatDate(r.fileDeletedAt)} after the retention period.
              Extracted details and history are kept.
            </div>
          ) : r.pageKeys.length > 0 ? (
            r.pageKeys.map((_, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- authenticated, sanitised image endpoint
              <img
                key={i}
                src={`/api/receipts/${r.id}/pages/${i + 1}`}
                alt={`Receipt page ${i + 1}`}
                className="w-full rounded-xl border bg-white shadow-xs"
              />
            ))
          ) : (
            <div className="bg-surface text-muted-foreground flex aspect-[3/4] items-center justify-center rounded-xl border border-dashed text-sm">
              No preview
            </div>
          )}
          {r.retentionUntil && !r.fileDeletedAt && (
            <p className="text-muted-foreground text-xs">
              File stored encrypted until {formatDate(r.retentionUntil)}, then deleted
              automatically.
            </p>
          )}
        </section>

        <div className="min-w-0 space-y-6">
          {r.status !== "REJECTED" && (
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
                <div className="space-y-1.5">
                  <CardTitle>Extracted from receipt</CardTitle>
                  <CardDescription>
                    OCR ({r.ocrEngine ?? "pending"}) · overall reading confidence{" "}
                    <ConfidenceMeter value={r.ocrConfidence} className="align-middle" />
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {r.status === "PROCESSING" ? (
                  <p className="text-muted-foreground text-sm">
                    Reading the receipt… refresh in a moment.
                  </p>
                ) : (
                  <CorrectionForm
                    receiptId={r.id}
                    fields={fields}
                    uncertain={uncertain}
                    providers={PROVIDER_CATALOGUE.map((p) => ({ code: p.code, name: p.name }))}
                    editable={open && canUpload}
                  />
                )}
              </CardContent>
            </Card>
          )}

          {canSubmit && (
            <Card>
              <CardHeader>
                <CardTitle>Verify with the provider</CardTitle>
                <CardDescription>
                  The transaction ID above is sent to the provider, which confirms the real amount,
                  currency and receiver.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SubmitReceiptForm
                  receiptId={r.id}
                  defaults={{
                    expectedAmount: fields.amount?.value ?? "",
                    customerReference: fields.sender?.value ?? "",
                  }}
                  receivingAccounts={accounts.map((a) => ({
                    value: a.id,
                    label: `${a.providerName} · ${a.accountName} · ${maskAccountNumber(a.accountNumber)}`,
                  }))}
                  blocked={
                    r.status === "NEEDS_REVIEW" && !canReview
                      ? "Resolve the highlighted issues by correcting the fields, or ask a reviewer to submit this receipt."
                      : null
                  }
                />
              </CardContent>
            </Card>
          )}

          {outcome && (
            <section
              aria-labelledby="verification-heading"
              className={cn(
                "rounded-xl border p-5",
                outcome === "VERIFIED"
                  ? "border-success/30 bg-success/8"
                  : outcome === "DUPLICATE"
                    ? "border-border bg-muted"
                    : "border-warning/40 bg-warning/10",
              )}
            >
              <div className="flex items-start gap-3">
                <OutcomeIcon className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <h2 id="verification-heading" className="text-lg font-semibold">
                    {outcome === "VERIFIED"
                      ? "Payment verified by the provider"
                      : outcome === "DUPLICATE"
                        ? "Duplicate — this payment was already verified"
                        : `Not verified — ${OUTCOME_META[outcome].label.toLowerCase()}`}
                  </h2>
                  <p className="text-foreground/80 mt-1 text-sm">{r.attempt.reason}</p>
                  {r.transaction && (
                    <Button variant="outline" size="sm" className="mt-3" asChild>
                      <Link
                        href={`/dashboard/verifications/${r.transaction.id}?attempt=${r.attemptId}`}
                      >
                        Verification details <ExternalLink />
                      </Link>
                    </Button>
                  )}
                </div>
                {r.transaction && <EnvironmentBadge environment={r.transaction.environment} />}
              </div>
            </section>
          )}

          {r.status === "DISMISSED" && (
            <p className="bg-muted rounded-lg border p-4 text-sm">Dismissed: {r.dismissedReason}</p>
          )}

          {open && (canUpload || canReview) && (
            <Card>
              <CardHeader>
                <CardTitle>Actions</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                {canUpload && !r.fileDeletedAt && (
                  <InlineAction
                    action={reprocessReceiptAction}
                    fields={{ receiptId: r.id }}
                    label="Re-run OCR"
                    icon={<RefreshCw />}
                    pendingLabel="Reading…"
                    className="[&_button]:w-full"
                  />
                )}
                {canReview && <DismissForm receiptId={r.id} />}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>History</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="space-y-3">
                {r.events.map((e) => (
                  <li key={e.id} className="text-sm">
                    <p className="font-medium">{EVENT_LABELS[e.type]}</p>
                    {eventDetail(e) && (
                      <p className="text-muted-foreground break-words">{eventDetail(e)}</p>
                    )}
                    <p className="text-muted-foreground text-xs">
                      {e.actor?.name ?? "PaySure"} · {fmt(e.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
