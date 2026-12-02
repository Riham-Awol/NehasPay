import { Mail, RotateCw, ShieldCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { InlineAction } from "@/components/forms/inline-action";
import { ForbiddenState } from "@/components/shared/forbidden-state";
import { PageHeader } from "@/components/shared/page-header";
import { InviteMemberDialog } from "@/components/team/invite-member-dialog";
import { MemberRoleForm } from "@/components/team/member-role-form";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  removeMemberAction,
  resendInvitationAction,
  revokeInvitationAction,
} from "@/lib/actions/team.actions";
import { canManageRank, hasPermission } from "@/lib/auth/guard";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { requireTenantContext } from "@/lib/auth/session";
import { formatDate, initials } from "@/lib/utils";
import { listInvitations, listMembers, listRoles } from "@/services/team.service";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const ctx = await requireTenantContext();
  if (!hasPermission(ctx, P.MEMBERS_READ)) return <ForbiddenState />;

  const [members, invitations, roles] = await Promise.all([
    listMembers(ctx),
    listInvitations(ctx),
    listRoles(),
  ]);
  const assignable = roles
    .filter((r) => canManageRank(ctx, r.rank))
    .map((r) => ({ key: r.key, name: r.name, description: r.description }));
  const canInvite = hasPermission(ctx, P.MEMBERS_INVITE) && assignable.length > 0;
  const canChangeRoles = hasPermission(ctx, P.MEMBERS_UPDATE_ROLE);
  const canRemove = hasPermission(ctx, P.MEMBERS_REMOVE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        description={`People with access to ${ctx.business.name}.`}
        actions={
          <>
            {hasPermission(ctx, P.ROLES_READ) && (
              <Button variant="outline" asChild>
                <Link href="/dashboard/team/roles">
                  <ShieldCheck /> Roles & permissions
                </Link>
              </Button>
            )}
            {canInvite && <InviteMemberDialog roles={assignable} />}
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {members.length} member{members.length === 1 ? "" : "s"}
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 sm:px-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="sr-only">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => {
                const isSelf = m.userId === ctx.user.id;
                const manageable = !isSelf && canManageRank(ctx, m.role.rank);
                return (
                  <TableRow key={m.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                          <AvatarFallback>{initials(m.user.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">
                            {m.user.name}{" "}
                            {isSelf && <span className="text-muted-foreground">(you)</span>}
                          </p>
                          <p className="text-muted-foreground truncate text-xs">{m.user.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {canChangeRoles && manageable ? (
                        <MemberRoleForm
                          membershipId={m.id}
                          currentRoleKey={m.role.key}
                          roles={assignable}
                          memberName={m.user.name}
                        />
                      ) : (
                        <Badge variant={m.role.key === "OWNER" ? "default" : "secondary"}>
                          {m.role.name}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {formatDate(m.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {canRemove && manageable && (
                        <InlineAction
                          action={removeMemberAction}
                          fields={{ membershipId: m.id }}
                          label="Remove"
                          icon={<Trash2 />}
                          variant="ghost"
                          pendingLabel="Removing…"
                          confirm={{
                            title: `Remove ${m.user.name}?`,
                            description: `They will immediately lose access to ${ctx.business.name}.`,
                          }}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pending invitations</CardTitle>
          <CardDescription>Invitations expire after 7 days.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-muted-foreground text-sm">No pending invitations.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {invitations.map((inv) => {
                const manageable =
                  hasPermission(ctx, P.MEMBERS_INVITE) && canManageRank(ctx, inv.role.rank);
                return (
                  <li key={inv.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <Mail
                      className="text-muted-foreground hidden size-4 sm:block"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{inv.email}</p>
                      <p className="text-muted-foreground text-xs">
                        {inv.role.name} · invited by {inv.invitedBy?.name ?? "—"} ·{" "}
                        {inv.expired ? (
                          <span className="text-destructive">expired</span>
                        ) : (
                          `expires ${formatDate(inv.expiresAt)}`
                        )}
                      </p>
                    </div>
                    {manageable && (
                      <div className="flex gap-2">
                        <InlineAction
                          action={resendInvitationAction}
                          fields={{ invitationId: inv.id }}
                          label="Resend"
                          icon={<RotateCw />}
                          pendingLabel="Sending…"
                        />
                        <InlineAction
                          action={revokeInvitationAction}
                          fields={{ invitationId: inv.id }}
                          label="Revoke"
                          icon={<X />}
                          variant="ghost"
                          pendingLabel="Revoking…"
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
