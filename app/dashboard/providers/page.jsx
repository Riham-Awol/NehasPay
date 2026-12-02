import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/providers";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function ProvidersPage() {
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
