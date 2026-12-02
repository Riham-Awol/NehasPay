import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/analytics";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function AnalyticsPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Understand verification trends across your business."
      capabilities={[
        "Volume trends",
        "Failure analysis",
        "Provider breakdown",
        "Scheduled reports",
      ]}
    />
  );
}
