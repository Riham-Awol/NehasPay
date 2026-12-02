"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { dashboardRoutes, routeForPath } from "@/lib/config/navigation";

export function Breadcrumbs() {
  const pathname = usePathname();
  const current = routeForPath(pathname);
  const parent = current?.parent ? dashboardRoutes[current.parent] : null;
  const isRoot = pathname === "/dashboard";

  const crumbs = isRoot ? [] : [parent, current].filter(Boolean);

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm">
        <li
          className={
            isRoot ? "text-foreground font-medium" : "text-muted-foreground hidden sm:block"
          }
        >
          {isRoot ? (
            "Dashboard"
          ) : (
            <Link href="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
          )}
        </li>
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={crumb.href} className="flex min-w-0 items-center gap-1.5">
              <ChevronRight
                className="text-muted-foreground hidden size-4 shrink-0 sm:block"
                aria-hidden="true"
              />
              {last ? (
                <span className="text-foreground truncate font-medium" aria-current="page">
                  {crumb.title}
                </span>
              ) : (
                <Link
                  href={crumb.href}
                  className="text-muted-foreground hover:text-foreground hidden truncate sm:block"
                >
                  {crumb.title}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
