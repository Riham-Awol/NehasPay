import { Database, Server } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSystemHealth } from "@/services/health.service";

const STATUS = {
  up: { label: "Operational", variant: "success" },
  down: { label: "Unavailable", variant: "destructive" },
  not_configured: { label: "Not configured", variant: "secondary" },
};

/** Live infrastructure status (server component — queries real services). */
export async function SystemStatusCard() {
  const health = await getSystemHealth();
  const rows = [
    { name: "PostgreSQL", icon: Database, ...health.checks.database },
    { name: "Redis queue", icon: Server, ...health.checks.redis },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>System status</CardTitle>
        <CardDescription>Live infrastructure checks</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {rows.map(({ name, icon: Icon, status, latencyMs }) => (
            <li key={name} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <Icon className="text-muted-foreground size-4" aria-hidden="true" />
              <span className="text-sm font-medium">{name}</span>
              {latencyMs !== undefined && (
                <span className="text-muted-foreground text-xs tabular-nums">{latencyMs} ms</span>
              )}
              <Badge variant={STATUS[status].variant} className="ml-auto">
                {STATUS[status].label}
              </Badge>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
