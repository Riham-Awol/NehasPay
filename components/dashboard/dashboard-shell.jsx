"use client";

import { useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/utils";
import { AppSidebar } from "./app-sidebar";
import { Topbar } from "./topbar";

/**
 * @param {{ user: object, tenant: { business: object, businesses: object[], roleName: string, permissions: string[] }, children: React.ReactNode }} props
 * `tenant` is a serialisable projection of the server-side TenantContext.
 */
export function DashboardShell({ user, tenant, children }) {
  const { collapsed } = useSidebar();
  return (
    <div className="bg-surface min-h-dvh">
      <AppSidebar tenant={tenant} />
      <div
        className={cn(
          "flex min-h-dvh flex-col transition-[padding] duration-200",
          collapsed ? "lg:pl-[4.5rem]" : "lg:pl-64",
        )}
      >
        <Topbar user={user} />
        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
