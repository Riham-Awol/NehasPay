"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { dashboardRoutes } from "@/lib/config/navigation";

export function Breadcrumbs() {
  const pathname = usePathname();
  const current = dashboardRoutes[pathname];
  const isRoot = pathname === "/dashboard";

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
        {!isRoot && current && (
          <>
            <ChevronRight
              className="text-muted-foreground hidden size-4 sm:block"
              aria-hidden="true"
            />
            <li className="text-foreground truncate font-medium" aria-current="page">
              {current.title}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}
