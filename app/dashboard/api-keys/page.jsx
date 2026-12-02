import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { hasPermission } from "@/lib/auth/guard";
import { requireTenantContext } from "@/lib/auth/session";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/api-keys";

export const metadata = { title: dashboardRoutes[HREF].title };

export default async function ApiKeysPage() {
  const ctx = await requireTenantContext();
  const required = dashboardRoutes[HREF].permission;
  if (required && !hasPermission(ctx, required)) return <ForbiddenState />;
  return (
    <ModulePlaceholder
      href={HREF}
      description="Create and manage keys for the PaySure API."
      capabilities={[
        "Test & live keys",
        "Scoped permissions",
        "Rotation & revocation",
        "Usage per key",
      ]}
    />
  );
}
