import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/docs";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function DocsPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Reference documentation for the PaySure API."
      capabilities={["REST reference", "Webhook events", "Code samples", "Sandbox guide"]}
    />
  );
}
