import {
  Banknote,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  FileUp,
  History,
  KeyRound,
  Plus,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ChartCard } from "@/components/dashboard/chart-card";
import { OutcomeDonut } from "@/components/dashboard/outcome-donut";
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
import { cn, formatDate, formatNumber, initials } from "@/lib/utils";
import { formatMoney } from "@/lib/utils/money";
import { SOURCE_LABELS } from "@/lib/verification/status";
import { getBusinessSummary } from "@/services/business.service";
import { METRIC_PERIODS, getVerificationMetrics } from "@/services/transactions.service";

export const metadata = { title: "Overview" };

const ACTIVITY_VERB = {
  VERIFIED: "verified",
  MISMATCH: "flagged a mismatch on",
  NOT_FOUND: "couldn't find",
  FAILED: "found a reversed payment",
  PENDING: "is waiting on",
  PROVIDER_ERROR: "hit a provider error on",
  DUPLICATE: "blocked a duplicate of",
};

function dayLabel(date) {
  const d = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (d >= today) return "Today";
  if (d >= new Date(today.getTime() - 86_400_000)) return "Yesterday";
  return "Earlier";
}

function Segmented({ label, options, current, hrefFor }) {
  return (
    <nav aria-label={label} className="bg-card inline-flex rounded-xl border p-1">
      {options.map(([value, text]) => (
        <Link
          key={value}
          href={hrefFor(value)}
          aria-current={String(current) === String(value) ? "true" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
            String(current) === String(value)
              ? "bg-lime text-navy-950"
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

  const pct = (n) =>
    metrics?.total ? `${Math.round((n / metrics.total) * 100)}% of attempts` : null;
  const canCreate = hasPermission(ctx, PERMISSIONS.VERIFICATIONS_CREATE);
  const quickActions = [
    canCreate && { href: "/dashboard/verifications/new", label: "Verify", icon: ShieldCheck },
    canCreate && { href: "/dashboard/receipts/upload", label: "Receipt", icon: FileUp },
    hasPermission(ctx, PERMISSIONS.API_KEYS_READ) && {
      href: "/dashboard/api-keys",
      label: "API",
      icon: KeyRound,
    },
    canRead && { href: "/dashboard/verifications", label: "History", icon: History },
  ].filter(Boolean);
  let n = 0;
  const activityGroups = metrics
    ? Object.entries(
        metrics.recent.reduce((acc, a) => {
          if (n++ < 5) (acc[dayLabel(a.createdAt)] ??= []).push(a);
          return acc;
        }, {}),
      )
    : [];

  const setupCard = (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Setup</CardTitle>
        <CardDescription>
          {summary.memberCount} member{summary.memberCount === 1 ? "" : "s"}
          {summary.pendingInvitations > 0 &&
            ` · ${summary.pendingInvitations} pending invitation${summary.pendingInvitations === 1 ? "" : "s"}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="bg-lime-soft mb-4 h-2 overflow-hidden rounded-full">
          <div
            className="bg-primary h-full rounded-full"
            style={{
              width: `${Math.round((setup.filter((s) => s.done).length / setup.length) * 100)}%`,
            }}
          />
        </div>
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
                <Link href={s.href} className="text-navy-900 flex-1 font-medium hover:underline">
                  {s.title}
                </Link>
              ) : (
                <span className={s.done ? "text-muted-foreground flex-1 line-through" : "flex-1"}>
                  {s.title}
                </span>
              )}
              {s.phase && <Badge variant="secondary">{s.phase}</Badge>}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );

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
          canCreate && (
            <Button variant="brand" asChild>
              <Link href="/dashboard/verifications/new">
                <Plus /> Verify a payment
              </Link>
            </Button>
          )
        }
      />

      {metrics && (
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
      )}
      {metrics &&
        environment === "LIVE" &&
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
      {metrics && environment === "SANDBOX" && (
        <FormMessage
          variant="warning"
          message="Showing sandbox data — simulated test results, not real payments."
        />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
        {/* Left column: workspace card, quick actions, setup */}
        <div className="grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-1">
          <div className="bg-primary relative flex min-h-48 flex-col overflow-hidden rounded-2xl p-5 text-white">
            <span
              aria-hidden="true"
              className="absolute -right-12 -bottom-16 size-52 rounded-full border-[28px] border-white/5"
            />
            <div className="flex items-center justify-between">
              <ShieldCheck className="text-lime size-6" aria-hidden="true" />
              <span className="text-xs tracking-wide text-white/60">
                {environment === "SANDBOX" ? "SANDBOX" : "LIVE"}
              </span>
            </div>
            <p className="mt-4 text-xl font-semibold">{ctx.business.name}</p>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-4">
              <div>
                <p className="text-xs text-white/60">Confirmed value</p>
                <p className="text-2xl font-bold whitespace-nowrap tabular-nums">
                  {primaryValue
                    ? formatMoney(primaryValue.amount, primaryValue.currency)
                    : formatMoney("0", ctx.business.currency)}
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="text-white/60">ROLE</p>
                <p className="font-semibold">{ctx.role.name}</p>
              </div>
            </div>
          </div>

          {quickActions.length > 0 && (
            <Card className="grid grid-cols-4 gap-1 p-3">
              {quickActions.map(({ href: to, label, icon: Icon }) => (
                <Link
                  key={to}
                  href={to}
                  className="hover:bg-muted flex flex-col items-center gap-1.5 rounded-xl py-2 text-xs font-medium"
                >
                  <span className="flex size-10 items-center justify-center rounded-xl border">
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  {label}
                </Link>
              ))}
            </Card>
          )}

          {setupCard}
          {hasPermission(ctx, PERMISSIONS.BUSINESS_UPDATE) && (
            <Suspense fallback={<Skeleton className="h-40 rounded-2xl" />}>
              <SystemStatusCard />
            </Suspense>
          )}
        </div>

        {/* Middle column: KPIs, trend, recent transactions */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          {metrics ? (
            <>
              <section
                aria-label="Verification metrics"
                className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3"
              >
                <StatCard
                  label="Successful"
                  icon={CheckCircle2}
                  value={formatNumber(metrics.successful)}
                  tag={pct(metrics.successful)}
                  hint="Provider-confirmed"
                />
                <StatCard
                  label="Failed"
                  icon={XCircle}
                  value={formatNumber(metrics.failed)}
                  tag={pct(metrics.failed)}
                  tagTone="bad"
                  hint="Mismatch, not found or reversed"
                />
                <StatCard
                  label="Pending"
                  icon={Clock}
                  value={formatNumber(metrics.pending)}
                  tag={pct(metrics.pending)}
                  tagTone="neutral"
                  hint="Unsettled or provider unavailable"
                />
                <StatCard
                  label="Total verifications"
                  icon={ShieldCheck}
                  value={formatNumber(metrics.total)}
                  hint={`Attempts · ${METRIC_PERIODS[days].toLowerCase()}`}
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

              <ChartCard
                title="Verified vs failed"
                description={`Attempts per day · ${environment === "LIVE" ? "live" : "sandbox"}`}
                action={
                  <div className="text-muted-foreground flex gap-4 text-xs">
                    <span className="flex items-center gap-1.5">
                      <span className="bg-primary size-2.5 rounded-full" /> Verified
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="bg-lime size-2.5 rounded-full" /> Failed
                    </span>
                  </div>
                }
              >
                <VerificationTrendChart data={metrics.trend} />
              </ChartCard>

              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
                  <CardTitle>Recent transactions</CardTitle>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/dashboard/verifications">View all</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {metrics.recent.length === 0 ? (
                    <p className="text-muted-foreground text-sm">No verification activity yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[34rem] text-sm">
                        <thead>
                          <tr className="bg-lime-soft text-muted-foreground text-left text-xs">
                            <th className="rounded-l-lg px-3 py-2.5 font-medium">Transaction</th>
                            <th className="px-3 py-2.5 font-medium">Date</th>
                            <th className="px-3 py-2.5 font-medium">Amount</th>
                            <th className="px-3 py-2.5 font-medium">Provider</th>
                            <th className="rounded-r-lg px-3 py-2.5 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.recent.slice(0, 6).map((a) => (
                            <tr key={a.id} className="hover:bg-muted/60 border-b last:border-0">
                              <td className="px-3 py-3">
                                <Link
                                  href={`/dashboard/verifications/${a.transaction.id}?attempt=${a.id}`}
                                  className="font-mono text-xs font-medium hover:underline"
                                >
                                  {a.transaction.transactionReference}
                                </Link>
                                <p className="text-muted-foreground text-xs">
                                  {SOURCE_LABELS[a.source]}
                                </p>
                              </td>
                              <td className="text-muted-foreground px-3 py-3 text-xs whitespace-nowrap">
                                {formatDate(a.createdAt, { dateStyle: "medium" })}
                                <br />
                                {formatDate(a.createdAt, {
                                  dateStyle: undefined,
                                  timeStyle: "short",
                                })}
                              </td>
                              <td className="px-3 py-3 font-medium whitespace-nowrap tabular-nums">
                                {formatMoney(a.expectedAmount, a.currency)}
                              </td>
                              <td className="text-muted-foreground px-3 py-3 text-xs">
                                {getProviderDefinition(a.transaction.providerCode)?.name}
                              </td>
                              <td className="px-3 py-3">
                                <StatusBadge status={a.outcome} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardContent className="text-muted-foreground p-6 text-sm">
                Your role doesn&apos;t include verification history.
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right column: outcome breakdown, activity */}
        {metrics && (
          <div className="grid min-w-0 gap-5 sm:grid-cols-2 lg:col-span-2 2xl:col-span-1 2xl:grid-cols-1">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Statistic</CardTitle>
                <CardDescription>
                  Attempts by outcome · {METRIC_PERIODS[days].toLowerCase()}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OutcomeDonut
                  metrics={{
                    successful: metrics.successful,
                    failed: metrics.failed,
                    pending: metrics.pending,
                    duplicates: metrics.duplicates,
                  }}
                />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Recent activity</CardTitle>
              </CardHeader>
              <CardContent>
                {activityGroups.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No activity yet.</p>
                ) : (
                  activityGroups.map(([group, items]) => (
                    <div key={group} className="mb-3 last:mb-0">
                      <p className="text-muted-foreground mb-2.5 text-xs font-medium">{group}</p>
                      <ol className="space-y-3.5">
                        {items.map((a) => (
                          <li key={a.id} className="flex gap-3 text-sm leading-snug">
                            <span className="bg-lime text-navy-950 flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold">
                              {a.submittedBy?.name ? initials(a.submittedBy.name) : "API"}
                            </span>
                            <div className="min-w-0">
                              <p>
                                <span className="font-semibold">
                                  {a.submittedBy?.name ?? "API"}
                                </span>{" "}
                                {ACTIVITY_VERB[a.outcome] ?? "checked"}{" "}
                                <span className="font-mono text-xs whitespace-nowrap">
                                  {a.transaction.transactionReference}
                                </span>
                              </p>
                              <p className="text-muted-foreground mt-0.5 text-xs">
                                {formatDate(a.createdAt, {
                                  dateStyle: undefined,
                                  timeStyle: "short",
                                })}{" "}
                                · {formatMoney(a.expectedAmount, a.currency)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
