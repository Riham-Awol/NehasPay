import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/api-keys";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function ApiKeysPage() {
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
