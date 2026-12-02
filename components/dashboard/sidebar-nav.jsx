"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { navForPermissions } from "@/lib/config/navigation";
import { cn } from "@/lib/utils";

function isActive(pathname, href) {
  return href === "/dashboard"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ collapsed = false, permissions = [] }) {
  const pathname = usePathname();
  const sections = navForPermissions(permissions);

  return (
    <nav aria-label="Dashboard" className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.title}>
          <p
            className={cn(
              "text-sidebar-muted mb-2 px-3 text-[11px] font-semibold tracking-wider uppercase",
              collapsed && "sr-only",
            )}
          >
            {section.title}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item.href);
              const Icon = item.icon;
              const link = (
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group focus-visible:outline-sidebar-primary flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      active ? "text-sidebar-primary" : "text-sidebar-muted group-hover:text-white",
                    )}
                    aria-hidden="true"
                  />
                  <span className={cn("truncate", collapsed && "sr-only")}>{item.title}</span>
                  {item.phase && !collapsed && (
                    <span className="text-sidebar-muted ml-auto rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-medium">
                      Soon
                    </span>
                  )}
                </Link>
              );
              return (
                <li key={item.href}>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>{link}</TooltipTrigger>
                      <TooltipContent side="right">{item.title}</TooltipContent>
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
