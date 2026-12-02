import {
  Banknote,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Plus,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ChartCard } from "@/components/dashboard/chart-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { SystemStatusCard } from "@/components/dashboard/system-status-card";
import { VerificationTrendChart } from "@/components/dashboard/verification-trend-chart";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/verification/badges";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { getProviderDefinition } from "@/lib/providers/catalogue";
import { cn, formatDate, formatNumber } from "@/lib/utils";
import { formatMoney } from "@/lib/utils/money";
import { SOURCE_LABELS } from "@/lib/verification/status";
import { getBusinessSummary } from "@/services/business.service";
import { METRIC_PERIODS, getVerificationMetrics } from "@/services/transactions.service";

export const metadata = { title: "Overview" };

function Segmented({ label, options, current, hrefFor }) {
  return (
    <nav aria-label={label} className="bg-card inline-flex rounded-lg border p-0.5">
      {options.map(([value, text]) => (
        <Link
          key={value}
          href={hrefFor(value)}
          aria-current={String(current) === String(value) ? "true" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
            String(current) === String(value)
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {text}
        </Link>
      ))}
    </nav>
  );
}

export default async function DashboardPage({ searchParams }) {
  const ctx = await requireTenantContext();
  const params = await searchParams;
  const environment = params.data === "sandbox" ? "SANDBOX" : "LIVE";
  const days = Object.keys(METRIC_PERIODS).includes(String(params.period))
    ? Number(params.period)
    : 30;
  const canRead = hasPermission(ctx, PERMISSIONS.VERIFICATIONS_READ);
  const [summary, metrics] = await Promise.all([
    getBusinessSummary(ctx),
    canRead ? getVerificationMetrics(ctx, { environment, days }) : null,
  ]);
  const href = (patch) => {
    const q = new URLSearchParams();
    const next = {
      data: environment === "SANDBOX" ? "sandbox" : undefined,
      period: days === 30 ? undefined : days,
      ...patch,
    };
    for (const [k, v] of Object.entries(next))
      if (v !== undefined && v !== "" && v !== null) q.set(k, v);
    return `/dashboard${q.size ? `?${q}` : ""}`;
  };
  const primaryValue = metrics?.confirmedValue[0];

  const setup = [
    { title: "Create your business", done: true, href: "/dashboard/business" },
    {
      title: "Add a receiving account",
      done: summary.receivingAccountCount > 0,
      href: "/dashboard/business",
      show: hasPermission(ctx, PERMISSIONS.RECEIVING_ACCOUNTS_READ),
    },
    {
      title: "Invite your team",
      done: summary.memberCount > 1,
      href: "/dashboard/team",
      show: hasPermission(ctx, PERMISSIONS.MEMBERS_INVITE),
    },
    {
      title: "Verify your first payment",
      done: (metrics?.total ?? 0) + (metrics?.otherEnvironmentAttempts ?? 0) > 0,
      href: "/dashboard/verifications/new",
      show: hasPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE),
    },
    { title: "Connect a live provider", phase: "Pending" },
  ].filter((s) => s.show !== false);

  return (
    <div className="space-y-6">
      {params.joined && (
        <FormMessage variant="success" message={`You've joined ${ctx.business.name}.`} />
      )}
      {params.created && (
        <FormMessage
          variant="success"
          message={`${ctx.business.name} is ready. You're its Business Owner.`}
        />
      )}
      <PageHeader
        title={`Welcome, ${ctx.user.name.split(" ")[0]}`}
        description={`${ctx.business.name} · ${ctx.role.name}`}
        actions={
          hasPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE) && (
            <Button variant="brand" asChild>
              <Link href="/dashboard/verifications/new">
                <Plus /> Verify a payment
              </Link>
            </Button>
          )
        }
      />

      {metrics && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label="Data environment"
              current={environment}
              hrefFor={(v) => href({ data: v === "SANDBOX" ? "sandbox" : undefined })}
              options={[
                ["LIVE", "Live data"],
                ["SANDBOX", "Sandbox data"],
              ]}
            />
            <Segmented
              label="Period"
              current={days}
              hrefFor={(v) => href({ period: Number(v) === 30 ? undefined : v })}
              options={Object.entries(METRIC_PERIODS).sort(
                ([a], [b]) => (Number(a) || 1e9) - (Number(b) || 1e9),
              )}
            />
          </div>

          {environment === "LIVE" &&
            metrics.total === 0 &&
            metrics.otherEnvironmentAttempts > 0 && (
              <FormMessage variant="info">
                No live verifications yet — live providers are pending authorization. You have{" "}
                {formatNumber(metrics.otherEnvironmentAttempts)} sandbox attempt
                {metrics.otherEnvironmentAttempts === 1 ? "" : "s"}.{" "}
                <Link href={href({ data: "sandbox" })} className="font-medium underline">
                  View sandbox data
                </Link>
              </FormMessage>
            )}
          {environment === "SANDBOX" && (
            <FormMessage
              variant="warning"
              message="Showing sandbox data — simulated test results, not real payments."
            />
          )}

          <section
            aria-label="Verification metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            <StatCard
              label="Total verifications"
              icon={ShieldCheck}
              value={formatNumber(metrics.total)}
              hint={`Attempts · ${METRIC_PERIODS[days].toLowerCase()}`}
            />
            <StatCard
              label="Successful"
              icon={CheckCircle2}
              value={formatNumber(metrics.successful)}
              hint={
                metrics.total
                  ? `${Math.round((metrics.successful / metrics.total) * 100)}% of attempts`
                  : "Provider-confirmed"
              }
            />
            <StatCard
              label="Failed"
              icon={XCircle}
              value={formatNumber(metrics.failed)}
              hint="Mismatch, not found or reversed"
            />
            <StatCard
              label="Pending"
              icon={Clock}
              value={formatNumber(metrics.pending)}
              hint="Unsettled or provider unavailable"
            />
            <StatCard
              label="Duplicate attempts"
              icon={Copy}
              value={formatNumber(metrics.duplicates)}
              hint="Blocked, not re-processed"
            />
            <StatCard
              label="Confirmed payment value"
              icon={Banknote}
              value={
                primaryValue
                  ? formatMoney(primaryValue.amount, primaryValue.currency)
                  : formatMoney("0", ctx.business.currency)
              }
              hint={
                metrics.confirmedValue.length > 1
                  ? `+ ${metrics.confirmedValue
                      .slice(1)
                      .map((v) => formatMoney(v.amount, v.currency))
                      .join(", ")}`
                  : `${primaryValue?.payments ?? 0} verified payment${primaryValue?.payments === 1 ? "" : "s"}`
              }
            />
          </section>

          <div className="grid gap-6 lg:grid-cols-3">
            <ChartCard
              className="lg:col-span-2"
              title="Verification volume"
              description={`Daily verified and failed attempts · ${environment === "LIVE" ? "live" : "sandbox"}`}
            >
              <VerificationTrendChart data={metrics.trend} />
            </ChartCard>
            <Card>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div className="space-y-1.5">
                  <CardTitle>Recent activity</CardTitle>
                  <CardDescription>Latest attempts</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/dashboard/verifications">View all</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {metrics.recent.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No verification activity yet.</p>
                ) : (
                  <ol className="space-y-1">
                    {metrics.recent.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/dashboard/verifications/${a.transaction.id}?attempt=${a.id}`}
                          className="hover:bg-muted flex items-center gap-3 rounded-md p-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-mono text-xs font-medium">
                              {a.transaction.transactionReference}
                            </p>
                            <p className="text-muted-foreground truncate text-xs">
                              {formatMoney(a.expectedAmount, a.currency)} ·{" "}
                              {getProviderDefinition(a.transaction.providerCode)?.name} ·{" "}
                              {SOURCE_LABELS[a.source]} ·{" "}
                              {formatDate(a.createdAt, { dateStyle: "short", timeStyle: "short" })}
                            </p>
                          </div>
                          <StatusBadge status={a.outcome} />
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Setup</CardTitle>
            <CardDescription>
              {summary.memberCount} member{summary.memberCount === 1 ? "" : "s"}
              {summary.pendingInvitations > 0 &&
                ` · ${summary.pendingInvitations} pending invitation${summary.pendingInvitations === 1 ? "" : "s"}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {setup.map((s) => (
                <li key={s.title} className="flex items-center gap-3 text-sm">
                  {s.done ? (
                    <CheckCircle2 className="text-success size-4 shrink-0" aria-label="Done" />
                  ) : (
                    <Circle
                      className="text-muted-foreground/60 size-4 shrink-0"
                      aria-label="Not done"
                    />
                  )}
                  {s.href && !s.done ? (
                    <Link href={s.href} className="text-brand flex-1 font-medium hover:underline">
                      {s.title}
                    </Link>
                  ) : (
                    <span
                      className={s.done ? "text-muted-foreground flex-1 line-through" : "flex-1"}
                    >
                      {s.title}
                    </span>
                  )}
                  {s.phase && <Badge variant="secondary">{s.phase}</Badge>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
        {hasPermission(ctx, PERMISSIONS.BUSINESS_UPDATE) && (
          <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
            <SystemStatusCard />
          </Suspense>
        )}
      </div>
    </div>
  );
}
