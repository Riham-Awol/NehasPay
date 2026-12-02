import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PreviewBanner } from "@/components/dashboard/preview-banner";
import { SidebarProvider } from "@/components/dashboard/sidebar-provider";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata = { title: { default: "Dashboard", template: "%s · PaySure Dashboard" } };

export default async function DashboardLayout({ children }) {
  const user = await getCurrentUser();
  return (
    <SidebarProvider>
      <DashboardShell user={user} banner={user ? null : <PreviewBanner />}>
        {children}
      </DashboardShell>
    </SidebarProvider>
  );
}
