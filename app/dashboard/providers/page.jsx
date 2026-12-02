import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/guard";
import { requireTenantContext } from "@/lib/auth/session";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/providers";

export const metadata = { title: dashboardRoutes[HREF].title };

export default async function ProvidersPage() {
  const ctx = await requireTenantContext();
  const required = dashboardRoutes[HREF].permission;
  if (required && !hasPermission(ctx, required)) return <ForbiddenState />;
  return (
    <ModulePlaceholder
      href={HREF}
      description="Manage authorized payment provider integrations."
      capabilities={[
        "Provider catalogue",
        "Credential management",
        "Connection health",
        "Per-provider limits",
      ]}
    />
  );
}
