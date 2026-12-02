import { ModulePlaceholder } from "@/components/dashboard/module-placeholder";
import { dashboardRoutes } from "@/lib/config/navigation";

const HREF = "/dashboard/team";

export const metadata = { title: dashboardRoutes[HREF].title };

export default function TeamPage() {
  return (
    <ModulePlaceholder
      href={HREF}
      description="Invite teammates and manage their roles."
      capabilities={[
        "Email invitations",
        "Role-based access",
        "Activity history",
        "Seat management",
      ]}
    />
  );
}
