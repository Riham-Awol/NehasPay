import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/guard";
import { requireTenantContext } from "@/lib/auth/session";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/verifications";

export const metadata = { title: dashboardRoutes[HREF].title };

export default async function VerificationsPage() {
  const ctx = await requireTenantContext();
  const required = dashboardRoutes[HREF].permission;
  if (required && !hasPermission(ctx, required)) return <ForbiddenState />;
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
