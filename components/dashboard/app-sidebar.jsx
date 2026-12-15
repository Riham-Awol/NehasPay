"use client";

import { PanelLeftClose, PanelLeftOpen, Plug } from "lucide-react";
import Link from "next/link";
import { Logo, LogoMark } from "@/components/shared/logo";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/hooks/use-sidebar";
import { cn } from "@/lib/utils";
import { SidebarNav } from "./sidebar-nav";
import { WorkspaceSwitcher } from "./workspace-switcher";

function SidebarBody({ collapsed, tenant }) {
  return (
    <>
      <div
        className={cn("flex h-16 shrink-0 items-center px-4", collapsed && "justify-center px-0")}
      >
        {collapsed ? <LogoMark /> : <Logo href="/dashboard" />}
      </div>
      <div className="px-3 pb-4">
        <WorkspaceSwitcher
          collapsed={collapsed}
          business={tenant.business}
          businesses={tenant.businesses}
          roleName={tenant.roleName}
        />
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-6">
        <SidebarNav collapsed={collapsed} permissions={tenant.permissions} />
      </div>
    </>
  );
}

/** Dark-green call-out at the foot of the sidebar (reference design's "Get Pro" card). */
function SandboxPromo() {
  return (
    <div className="bg-primary relative mx-3 mb-3 overflow-hidden rounded-2xl p-4 text-sm text-white/85">
      <span
        aria-hidden="true"
        className="absolute -top-8 -right-8 size-24 rounded-full bg-white/10"
      />
      <span className="text-lime mb-3 flex size-9 items-center justify-center rounded-xl bg-white/12">
        <Plug className="size-4" aria-hidden="true" />
      </span>
      <p className="relative mb-3 leading-snug">
        Live checks with telebirr, CBE Birr and CBE start once each provider authorises PaySure.
      </p>
      <Link
        href="/dashboard/providers"
        className="bg-lime text-navy-950 inline-flex h-9 items-center rounded-lg px-4 font-semibold hover:opacity-90"
      >
        See providers
      </Link>
    </div>
  );
}

/** Desktop: fixed, collapsible rail. Mobile: slide-over drawer. */
export function AppSidebar({ tenant }) {
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useSidebar();

  return (
    <>
      <aside
        className={cn(
          "border-sidebar-border bg-sidebar fixed inset-y-0 left-0 z-30 hidden flex-col border-r transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.5rem]" : "w-64",
        )}
      >
        <SidebarBody collapsed={collapsed} tenant={tenant} />
        {!collapsed && <SandboxPromo />}
        <div className="border-sidebar-border border-t p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={cn(
              "text-sidebar-muted hover:bg-muted hover:text-foreground flex h-9 w-full items-center gap-3 rounded-xl px-3 text-sm transition-colors",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
            <span className={cn(collapsed && "sr-only")}>Collapse</span>
          </button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          className="border-sidebar-border bg-sidebar text-sidebar-foreground gap-0 p-0"
        >
          <SheetTitle className="sr-only">Dashboard navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Navigate between dashboard sections
          </SheetDescription>
          <SidebarBody collapsed={false} tenant={tenant} />
        </SheetContent>
      </Sheet>
    </>
  );
}
