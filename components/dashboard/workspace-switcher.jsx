"use client";

import { Building2, Check, ChevronsUpDown, Plus } from "lucide-react";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchBusinessAction } from "@/lib/actions/account.actions";
import { cn } from "@/lib/utils";

/** Business switcher. Switching is verified server-side against memberships. */
export function WorkspaceSwitcher({ business, businesses = [], roleName, collapsed = false }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "border-sidebar-border focus-visible:outline-sidebar-primary flex w-full items-center gap-3 rounded-lg border bg-white/[0.03] p-2 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-2",
          collapsed && "justify-center",
        )}
        aria-label={`Current business: ${business?.name}. Switch business`}
      >
        <span className="bg-sidebar-accent text-sidebar-primary flex size-8 shrink-0 items-center justify-center rounded-md">
          <Building2 className="size-4" aria-hidden="true" />
        </span>
        <span className={cn("min-w-0 flex-1", collapsed && "sr-only")}>
          <span className="block truncate text-sm font-medium text-white">{business?.name}</span>
          <span className="text-sidebar-muted block truncate text-xs">{roleName}</span>
        </span>
        {!collapsed && (
          <ChevronsUpDown className="text-sidebar-muted size-4 shrink-0" aria-hidden="true" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-muted-foreground text-xs font-medium">
          Your businesses
        </DropdownMenuLabel>
        {businesses.map((b) => (
          <form key={b.id} action={switchBusinessAction}>
            <input type="hidden" name="businessId" value={b.id} />
            <DropdownMenuItem asChild>
              <button type="submit" className="w-full" disabled={b.id === business?.id}>
                <Building2 />
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate">{b.name}</span>
                  <span className="text-muted-foreground block truncate text-xs">{b.roleName}</span>
                </span>
                {b.id === business?.id && <Check className="!text-brand" aria-label="Current" />}
              </button>
            </DropdownMenuItem>
          </form>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding">
            <Plus /> Create a business
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
