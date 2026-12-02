import { CheckCircle2, Circle, Clock, FileText, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ChartCard } from "@/components/dashboard/chart-card";
import { StatCard } from "@/components/dashboard/stat-card";
import { SystemStatusCard } from "@/components/dashboard/system-status-card";
import { VerificationTrendChart } from "@/components/dashboard/verification-trend-chart";
import { FormMessage } from "@/components/forms/form-message";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { getBusinessSummary } from "@/services/business.service";

export const metadata = { title: "Overview" };

// Verification metrics stay null until Phase 3 provides real data.
const stats = [
  { label: "Verifications", icon: ShieldCheck, value: null },
  { label: "Success rate", icon: CheckCircle2, value: null },
  { label: "Receipts processed", icon: FileText, value: null },
  { label: "Avg. response time", icon: Clock, value: null },
];

export default async function DashboardPage({ searchParams }) {
  const ctx = await requireTenantContext();
  const { joined, created } = await searchParams;
  const summary = await getBusinessSummary(ctx);
  const canSeeSystem = hasPermission(ctx, PERMISSIONS.BUSINESS_UPDATE);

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
    { title: "Connect a payment provider", phase: 3 },
    { title: "Generate an API key", phase: 5 },
  ].filter((s) => s.show !== false);

  return (
    <div className="space-y-6">
      {joined && <FormMessage variant="success" message={`You've joined ${ctx.business.name}.`} />}
      {created && (
        <FormMessage
          variant="success"
          message={`${ctx.business.name} is ready. You're its Business Owner.`}
        />
      )}
      <PageHeader
        title={`Welcome, ${ctx.user.name.split(" ")[0]}`}
        description={`${ctx.business.name} · ${ctx.role.name}`}
      />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard
            key={stat.label}
            {...stat}
            unavailableLabel="Available when verification launches"
          />
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Verification volume"
          description="Daily verified and failed checks"
        >
          <VerificationTrendChart data={[]} />
        </ChartCard>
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
                  {s.phase && <Badge variant="secondary">Phase {s.phase}</Badge>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      {canSeeSystem && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
            <SystemStatusCard />
          </Suspense>
        </div>
      )}
    </div>
  );
}
