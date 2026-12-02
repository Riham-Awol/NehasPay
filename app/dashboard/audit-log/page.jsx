import { ScrollText } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils";
import { listAuditLogs } from "@/services/audit.service";

export const metadata = { title: "Audit log" };

const describe = (log) => {
  const m = log.metadata ?? {};
  if (log.action === "member.role_changed") return `${m.from} → ${m.to}`;
  if (log.action === "invitation.created") return `${m.email} as ${m.role}`;
  if (m.email) return m.email;
  if (m.fields) return `Fields: ${m.fields.join(", ")}`;
  return "";
};

export default async function AuditLogPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.AUDIT_READ)) return <ForbiddenState />;
  const logs = await listAuditLogs(ctx, { take: 200 });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="An append-only record of security-relevant activity in this business (latest 200)."
      />
      {logs.length === 0 ? (
        <EmptyState icon={ScrollText} title="No activity yet" />
      ) : (
        <Card>
          <CardContent className="p-0 sm:p-2">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead className="hidden lg:table-cell">Details</TableHead>
                  <TableHead className="hidden md:table-cell">IP</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {formatDate(log.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                    </TableCell>
                    <TableCell>
                      <code className="bg-muted rounded px-1.5 py-0.5 text-xs">{log.action}</code>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {log.actor?.name ?? "System"}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden lg:table-cell">
                      {describe(log)}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden font-mono text-xs md:table-cell">
                      {log.ipAddress ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
