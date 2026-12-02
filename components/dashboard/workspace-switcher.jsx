import { Building2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Displays the active organization. Becomes a dropdown switcher once users
 * can belong to multiple organizations (Phase 2).
 */
export function WorkspaceSwitcher({ name = "No workspace", collapsed = false }) {
  return (
    <div
      className={cn(
        "border-sidebar-border flex items-center gap-3 rounded-lg border bg-white/[0.03] p-2",
        collapsed && "justify-center",
      )}
    >
      <span className="bg-sidebar-accent text-sidebar-primary flex size-8 shrink-0 items-center justify-center rounded-md">
        <Building2 className="size-4" aria-hidden="true" />
      </span>
      <div className={cn("min-w-0", collapsed && "sr-only")}>
        <p className="truncate text-sm font-medium text-white">{name}</p>
        <p className="text-sidebar-muted truncate text-xs">Workspace</p>
      </div>
    </div>
  );
}
