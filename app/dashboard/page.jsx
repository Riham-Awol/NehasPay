import { CheckCircle2, Clock, FileText, ShieldCheck } from "lucide-react";
import { Suspense } from "react";
import { ChartCard } from "@/components/dashboard/chart-card";
import { GettingStarted } from "@/components/dashboard/getting-started";
import { StatCard } from "@/components/dashboard/stat-card";
import { SystemStatusCard } from "@/components/dashboard/system-status-card";
import { VerificationTrendChart } from "@/components/dashboard/verification-trend-chart";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

// Metrics are null until the verification module (Phase 3) provides real data.
const stats = [
  { label: "Verifications", icon: ShieldCheck, value: null },
  { label: "Success rate", icon: CheckCircle2, value: null },
  { label: "Receipts processed", icon: FileText, value: null },
  { label: "Avg. response time", icon: Clock, value: null },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Overview" description="Your payment verification activity at a glance." />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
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
        <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
          <SystemStatusCard />
        </Suspense>
      </div>

      <GettingStarted />
    </div>
  );
}
