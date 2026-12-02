import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/billing";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function BillingPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Track usage and manage your subscription."
      capabilities={["Usage metering", "Invoices", "Payment methods", "Spending alerts"]}
    />
  );
}
