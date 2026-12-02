import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/verifications";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function VerificationsPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Look up transactions and review verification results."
      capabilities={[
        "Transaction ID lookup",
        "Bulk verification",
        "Result history & filters",
        "Export to CSV",
      ]}
    />
  );
}
