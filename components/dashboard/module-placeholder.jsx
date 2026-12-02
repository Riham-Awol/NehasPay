import { Construction } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { dashboardRoutes } from "@/lib/config/navigation";

/**
 * Placeholder for dashboard modules scheduled for later phases.
 * Replace the page that renders this with the real module when it ships.
 */
export function ModulePlaceholder({ href, description, capabilities = [] }) {
  const route = dashboardRoutes[href];
  const Icon = route?.icon ?? Construction;
  return (
    <div className="space-y-6">
      <PageHeader
        title={route?.title ?? "Coming soon"}
        description={description}
        actions={route?.phase ? <Badge variant="brand">Planned · Phase {route.phase}</Badge> : null}
      />
      <EmptyState
        icon={Icon}
        title={`${route?.title ?? "This module"} is not available yet`}
        description="This area is part of the PaySure roadmap. It will appear here automatically when released."
        action={
          capabilities.length > 0 ? (
            <ul className="text-muted-foreground grid gap-2 text-left text-sm sm:grid-cols-2">
              {capabilities.map((c) => (
                <li key={c} className="flex items-center gap-2">
                  <span className="bg-brand size-1.5 rounded-full" aria-hidden="true" />
                  {c}
                </li>
              ))}
            </ul>
          ) : null
        }
      />
    </div>
  );
}
