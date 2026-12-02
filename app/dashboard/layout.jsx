import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SidebarProvider } from "@/components/dashboard/sidebar-provider";
import { requireTenantContext } from "@/lib/auth/session";

export const metadata = { title: { default: "Dashboard", template: "%s · PaySure Dashboard" } };

/**
 * Authoritative gate for every /dashboard page: validates the session against
 * the database and resolves the active business + permissions. Users without
 * a session go to /login; users without a business go to /onboarding.
 */
export default async function DashboardLayout({ children }) {
  const ctx = await requireTenantContext();
  const user = { name: ctx.user.name, email: ctx.user.email };
  const tenant = {
    business: { id: ctx.business.id, name: ctx.business.name },
    businesses: ctx.businesses,
    roleName: ctx.role.name,
    permissions: [...ctx.permissions],
  };
  return (
    <SidebarProvider>
      <DashboardShell user={user} tenant={tenant}>
        {children}
      </DashboardShell>
    </SidebarProvider>
  );
}
