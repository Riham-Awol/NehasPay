import { Check, Minus } from "lucide-react";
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
import { PERMISSIONS as P, PERMISSION_CATALOGUE } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { listRoles } from "@/services/team.service";

export const metadata = { title: "Roles & permissions" };

export default async function RolesPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.ROLES_READ)) return <ForbiddenState />;
  const roles = await listRoles();
  const granted = new Map(
    roles.map((r) => [r.key, new Set(r.permissions.map((p) => p.permission.key))]),
  );
  const groups = [...new Set(PERMISSION_CATALOGUE.map((p) => p.group))];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & permissions"
        description="Access is granted by permission, not role name. Members can only manage people in roles below their own."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {roles.map((r) => (
          <Card key={r.key}>
            <CardContent className="p-5">
              <p className="text-navy-950 font-semibold">{r.name}</p>
              <p className="text-muted-foreground mt-1 text-sm">{r.description}</p>
              <p className="text-muted-foreground mt-3 text-xs">
                {r.permissions.length} permissions
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-0 sm:p-2">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Permission</TableHead>
                {roles.map((r) => (
                  <TableHead key={r.key} className="text-center">
                    {r.name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.flatMap((group) => [
                <TableRow key={group} className="bg-muted/40 hover:bg-muted/40">
                  <TableCell
                    colSpan={roles.length + 1}
                    className="text-muted-foreground py-2 text-xs font-semibold tracking-wide uppercase"
                  >
                    {group}
                  </TableCell>
                </TableRow>,
                ...PERMISSION_CATALOGUE.filter((p) => p.group === group).map((p) => (
                  <TableRow key={p.key}>
                    <TableCell>
                      <p className="font-medium">{p.name}</p>
                      <p className="text-muted-foreground text-xs">{p.description}</p>
                    </TableCell>
                    {roles.map((r) => (
                      <TableCell key={r.key} className="text-center">
                        {granted.get(r.key).has(p.key) ? (
                          <Check className="text-success mx-auto size-4" aria-label="Granted" />
                        ) : (
                          <Minus
                            className="text-muted-foreground/40 mx-auto size-4"
                            aria-label="Not granted"
                          />
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                )),
              ])}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
