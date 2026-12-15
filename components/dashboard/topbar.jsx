"use client";

import { Bell, Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/hooks/use-sidebar";
import { Breadcrumbs } from "./breadcrumbs";
import { UserMenu } from "./user-menu";

export function Topbar({ user }) {
  const { setMobileOpen } = useSidebar();

  return (
    <header className="bg-surface/90 sticky top-0 z-20 flex h-18 items-center gap-3 px-4 backdrop-blur-md sm:px-6 lg:px-8">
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
        <form
          action="/dashboard/verifications"
          role="search"
          className="bg-card focus-within:outline-ring hidden h-10 w-64 items-center gap-2 rounded-full border px-4 focus-within:outline-2 md:flex"
        >
          <Search className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
          <input
            name="q"
            type="search"
            placeholder="Search transaction ID"
            aria-label="Search verifications"
            className="placeholder:text-muted-foreground w-full bg-transparent text-sm outline-none"
          />
        </form>
        <Button
          variant="outline"
          size="icon"
          className="rounded-full"
          aria-label="Notifications (coming soon)"
          disabled
        >
          <Bell className="size-4.5" />
        </Button>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
