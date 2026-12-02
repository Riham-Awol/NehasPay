import { ArrowLeft, Check, FlaskConical, Minus, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EnvironmentBadge,
  OUTCOME_ICONS,
  ReviewBadge,
  StatusBadge,
} from "@/components/verification/badges";
import { ReviewPanel } from "@/components/verification/review-panel";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { getProviderDefinition } from "@/lib/providers/catalogue";
import { cn, formatDate } from "@/lib/utils";
import { formatMoney } from "@/lib/utils/money";
import { OUTCOME_META, REVIEW_ACTION_LABELS, SOURCE_LABELS } from "@/lib/verification/status";
import { maskAccountNumber } from "@/services/business.service";
import { getTransactionDetail } from "@/services/transactions.service";

export const metadata = { title: "Transaction" };

const fmtTime = (d) => formatDate(d, { dateStyle: "medium", timeStyle: "medium" });

const SOURCES = {
  provider: { label: "Confirmed by provider", className: "bg-success/12 text-success" },
  earlier: {
    label: "Confirmed by provider (original verification)",
    className: "bg-success/12 text-success",
  },
  submitted: { label: "Submitted by you", className: "bg-brand-soft text-brand" },
  system: { label: "Recorded by PaySure", className: "bg-secondary text-secondary-foreground" },
  unavailable: { label: "Not available", className: "bg-muted text-muted-foreground" },
};

function Provenance({ kind }) {
  const s = SOURCES[kind];
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        s.className,
      )}
    >
      {s.label}
    </span>
  );
}

function Unavailable({ children = "Not provided by the provider" }) {
  return <span className="text-muted-foreground italic">{children}</span>;
}

function MatchValue({ match, label }) {
  if (match === true)
    return (
      <span className="text-success inline-flex items-center gap-1.5 font-medium">
        <Check className="size-4" aria-hidden="true" /> {label} matches
      </span>
    );
  if (match === false)
    return (
      <span className="text-destructive inline-flex items-center gap-1.5 font-medium">
        <X className="size-4" aria-hidden="true" /> {label} does not match
      </span>
    );
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 italic">
      <Minus className="size-4" aria-hidden="true" /> Not confirmed
    </span>
  );
}

function FactRow({ label, children, source }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[200px_1fr_auto] sm:items-center sm:gap-4">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
      <dd className="sm:text-right">{source && <Provenance kind={source} />}</dd>
    </div>
  );
}

export default async function TransactionPage({ params, searchParams }) {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.VERIFICATIONS_READ)) return <ForbiddenState />;
  const { id } = await params;
  const { attempt: attemptParam } = await searchParams;

  let t;
  try {
    t = await getTransactionDetail(ctx, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const attempt = t.attempts.find((a) => a.id === attemptParam) ?? t.attempts[0];
  const isDuplicate = attempt.outcome === "DUPLICATE";
  // For duplicate attempts nothing was asked of the provider: show the facts
  // confirmed by the original verification, labelled as such.
  const facts = isDuplicate
    ? {
        amount: t.actualAmount,
        currency: t.actualCurrency,
        paidAt: t.paidAt,
        receiver: t.receiverAccount,
        evidence: t.providerEvidenceRef,
        checks: {
          amount: { match: t.amountMatch },
          currency: { match: t.currencyMatch },
          receiver: { match: t.receiverMatch },
        },
      }
    : {
        amount: attempt.actualAmount,
        currency: attempt.actualCurrency,
        paidAt: attempt.paidAt,
        receiver: attempt.receiverAccount,
        evidence: attempt.providerEvidenceRef,
        checks: attempt.checks,
      };
  const confirmedSource = isDuplicate ? "earlier" : "provider";
  const provider = getProviderDefinition(t.providerCode);
  const meta = OUTCOME_META[attempt.outcome];
  const Icon = OUTCOME_ICONS[attempt.outcome];
  const laterDuplicates = t.attempts.filter(
    (a) => a.outcome === "DUPLICATE" && a.createdAt > attempt.createdAt,
  ).length;

  const duplicateStatus = isDuplicate
    ? "Duplicate attempt — this payment was already verified or being processed, so it was not checked again."
    : t.status === "VERIFIED" && t.duplicateAttemptCount > 0
      ? `Original verification. ${t.duplicateAttemptCount} later duplicate attempt${t.duplicateAttemptCount === 1 ? " was" : "s were"} blocked.`
      : t.attemptCount > 1
        ? `Not a duplicate. This payment has ${t.attemptCount} attempts${laterDuplicates ? `, ${laterDuplicates} blocked as duplicates` : ""}.`
        : "First submission of this transaction.";

  const tone = {
    success: "border-success/30 bg-success/8 text-success",
    destructive: "border-destructive/30 bg-destructive/5 text-destructive",
    warning: "border-warning/40 bg-warning/10 text-warning-foreground",
    muted: "border-border bg-muted text-muted-foreground",
  }[meta.tone];

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2">
          <Link href="/dashboard/verifications">
            <ArrowLeft /> Transaction history
          </Link>
        </Button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-navy-950 min-w-0 font-mono text-xl font-semibold tracking-tight break-all sm:text-2xl">
            {t.transactionReference}
          </h1>
          <div className="flex flex-wrap gap-2">
            <StatusBadge status={t.status} />
            <ReviewBadge state={t.reviewState} />
            <EnvironmentBadge environment={t.environment} />
          </div>
        </div>
      </div>

      {t.environment === "SANDBOX" && (
        <div className="bg-surface flex items-start gap-3 rounded-lg border border-dashed p-4 text-sm">
          <FlaskConical className="text-brand mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            <strong>Sandbox transaction.</strong> These results were produced by the PaySure Sandbox
            test provider. They are simulated and do not represent a real payment.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="result-heading" className={cn("rounded-xl border p-5", tone)}>
            <div className="flex items-start gap-3">
              <Icon className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 id="result-heading" className="text-lg font-semibold">
                  {meta.headline}
                </h2>
                <p className="text-foreground/80 mt-1 text-sm">{attempt.reason}</p>
                <p className="text-foreground/60 mt-2 text-xs">
                  {SOURCE_LABELS[attempt.source]} attempt by{" "}
                  {attempt.submittedBy?.name ?? "a former member"} · {fmtTime(attempt.createdAt)}
                  {attempt.id !== t.attempts[0].id && " · viewing an earlier attempt"}
                </p>
              </div>
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Verification result</CardTitle>
              <CardDescription>
                Facts confirmed by the provider are labelled separately from what you submitted.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <FactRow label="Verification status" source="system">
                  <StatusBadge status={attempt.outcome} />
                </FactRow>
                <FactRow label="Transaction reference" source="submitted">
                  <span className="font-mono">{t.transactionReference}</span>
                </FactRow>
                <FactRow label="Provider" source="system">
                  {provider?.name ?? t.providerCode}{" "}
                  <EnvironmentBadge environment={t.environment} />
                </FactRow>
                <FactRow
                  label="Actual amount"
                  source={facts.amount != null ? confirmedSource : "unavailable"}
                >
                  {facts.amount != null ? (
                    <span className="font-medium tabular-nums">
                      {formatMoney(facts.amount, facts.currency ?? attempt.currency)}
                    </span>
                  ) : (
                    <Unavailable />
                  )}
                </FactRow>
                <FactRow label="Expected amount" source="submitted">
                  <span className="tabular-nums">
                    {formatMoney(attempt.expectedAmount, attempt.currency)}
                  </span>{" "}
                  {facts.checks?.amount && (
                    <span className="ml-2">
                      <MatchValue match={facts.checks.amount.match} label="Amount" />
                    </span>
                  )}
                </FactRow>
                <FactRow label="Currency" source={facts.currency ? confirmedSource : "submitted"}>
                  {attempt.currency}
                  {facts.currency ? (
                    <span className="ml-2">
                      <MatchValue match={facts.checks?.currency?.match ?? null} label="Currency" />
                    </span>
                  ) : (
                    <span className="ml-2">
                      <Unavailable>Not confirmed by the provider</Unavailable>
                    </span>
                  )}
                </FactRow>
                <FactRow
                  label="Payment date"
                  source={facts.paidAt ? confirmedSource : "unavailable"}
                >
                  {facts.paidAt ? fmtTime(facts.paidAt) : <Unavailable />}
                </FactRow>
                <FactRow
                  label="Receiver match"
                  source={facts.receiver ? confirmedSource : "unavailable"}
                >
                  <MatchValue
                    match={facts.checks?.receiver?.match ?? null}
                    label="Receiving account"
                  />
                  <span className="text-muted-foreground mt-1 block text-xs">
                    Expected {maskAccountNumber(attempt.expectedReceiverAccount)}
                    {facts.receiver
                      ? ` · provider reported ${maskAccountNumber(facts.receiver)}`
                      : " · provider did not report a receiver"}
                  </span>
                </FactRow>
                <FactRow label="Duplicate status" source="system">
                  {duplicateStatus}
                </FactRow>
                <FactRow label="Verification timestamp" source="system">
                  {fmtTime(attempt.createdAt)}
                </FactRow>
                <FactRow
                  label="Provider evidence reference"
                  source={facts.evidence ? confirmedSource : "unavailable"}
                >
                  {facts.evidence ? (
                    <code className="bg-muted rounded px-1.5 py-0.5 text-xs">{facts.evidence}</code>
                  ) : (
                    <Unavailable />
                  )}
                </FactRow>
                {attempt.providerErrorCode && (
                  <FactRow label="Provider error" source="system">
                    <code className="text-xs">{attempt.providerErrorCode}</code>
                  </FactRow>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Order details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <FactRow label="External order ID">
                  <span className="font-mono">{t.externalOrderId ?? "—"}</span>
                </FactRow>
                <FactRow label="Customer reference">
                  {t.customerReference ?? <span className="text-muted-foreground">—</span>}
                </FactRow>
                <FactRow label="Receiving account">
                  {t.expectedReceivingAccount
                    ? `${t.expectedReceivingAccount.providerName} · ${t.expectedReceivingAccount.accountName}`
                    : "Removed account"}{" "}
                  · {maskAccountNumber(t.expectedReceiverAccount)}
                </FactRow>
                {t.payerName && (
                  <FactRow label="Payer (per provider)" source="provider">
                    {t.payerName}
                  </FactRow>
                )}
                <FactRow label="First submitted">{fmtTime(t.createdAt)}</FactRow>
              </dl>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-6">
          {(hasPermission(ctx, P.VERIFICATIONS_REVIEW) ||
            hasPermission(ctx, P.VERIFICATIONS_CREATE)) && (
            <Card>
              <CardHeader>
                <CardTitle>Review</CardTitle>
                <CardDescription>
                  Review state: {t.reviewState === "NONE" ? "none" : t.reviewState.toLowerCase()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ReviewPanel
                  transactionId={t.id}
                  status={t.status}
                  reviewState={t.reviewState}
                  canReview={hasPermission(ctx, P.VERIFICATIONS_REVIEW)}
                  canRecheck={hasPermission(ctx, P.VERIFICATIONS_CREATE)}
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Attempts</CardTitle>
              <CardDescription>
                {t.attemptCount} saved · {t.duplicateAttemptCount} duplicate
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="space-y-1">
                {t.attempts.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/dashboard/verifications/${t.id}?attempt=${a.id}`}
                      aria-current={a.id === attempt.id ? "true" : undefined}
                      className={cn(
                        "hover:bg-muted block rounded-md p-2 text-sm",
                        a.id === attempt.id && "bg-muted",
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <StatusBadge status={a.outcome} />
                        <span className="text-muted-foreground text-xs">
                          {SOURCE_LABELS[a.source]}
                        </span>
                      </span>
                      <span className="text-muted-foreground mt-1 block text-xs">
                        {a.submittedBy?.name ?? "Former member"} · {fmtTime(a.createdAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Review log</CardTitle>
            </CardHeader>
            <CardContent>
              {t.reviewActions.length === 0 ? (
                <p className="text-muted-foreground text-sm">No review actions yet.</p>
              ) : (
                <ol className="space-y-3">
                  {t.reviewActions.map((r) => (
                    <li key={r.id} className="text-sm">
                      <p className="font-medium">{REVIEW_ACTION_LABELS[r.action]}</p>
                      {r.note && (
                        <p className="text-muted-foreground mt-0.5 whitespace-pre-wrap">{r.note}</p>
                      )}
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {r.actor?.name ?? "Former member"} · {fmtTime(r.createdAt)}
                        {r.fromState !== r.toState && (
                          <>
                            {" "}
                            ·{" "}
                            <Badge variant="secondary" className="ml-1">
                              {r.fromState.toLowerCase()} → {r.toState.toLowerCase()}
                            </Badge>
                          </>
                        )}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
