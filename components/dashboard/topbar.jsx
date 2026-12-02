"use client";

import { Bell, Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/hooks/use-sidebar";
import { Breadcrumbs } from "./breadcrumbs";
import { UserMenu } from "./user-menu";

export function Topbar({ user }) {
  const { setMobileOpen } = useSidebar();

  return (
    <header className="bg-background/90 sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 backdrop-blur-md sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="-ml-2 lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </Button>

      <Breadcrumbs />

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <Button variant="ghost" size="icon" aria-label="Search (coming soon)" disabled>
          <Search className="size-4.5" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Notifications (coming soon)" disabled>
          <Bell className="size-4.5" />
        </Button>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
