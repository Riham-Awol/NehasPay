import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/settings";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function SettingsPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Manage your organization profile and preferences."
      capabilities={["Business profile", "Security settings", "Notifications", "Audit log"]}
    />
  );
}
