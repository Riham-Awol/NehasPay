import { Monitor, Smartphone } from "lucide-react";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { ProfileForm } from "@/components/account/profile-form";
import { SignOutOthers } from "@/components/account/sign-out-others";
import { InlineAction } from "@/components/forms/inline-action";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { revokeSessionAction } from "@/lib/actions/account.actions";
import { requireTenantContext } from "@/lib/auth/session";
import { formatDate } from "@/lib/utils";
import { describeUserAgent } from "@/lib/utils/user-agent";
import { listSessions } from "@/services/session.service";

export const metadata = { title: "Account & security" };

const fmt = (d) => formatDate(d, { dateStyle: "medium", timeStyle: "short" });

export default async function AccountPage() {
  const ctx = await requireTenantContext();
  const sessions = await listSessions(ctx.user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account & security"
        description="Your personal profile, password and signed-in devices."
      />
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileForm user={{ name: ctx.user.name, email: ctx.user.email }} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Changing your password signs out every other session.</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle>Active sessions</CardTitle>
            <CardDescription>
              Sessions expire after 12 hours of inactivity or 7 days at most.
            </CardDescription>
          </div>
          <SignOutOthers hasOthers={sessions.length > 1} />
        </CardHeader>
        <CardContent>
          <ul className="divide-y rounded-lg border">
            {sessions.map((s) => {
              const current = s.id === ctx.session.id;
              const mobile = /iPhone|Android|Mobile/.test(s.userAgent ?? "");
              const Icon = mobile ? Smartphone : Monitor;
              return (
                <li key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <Icon
                    className="text-muted-foreground hidden size-5 sm:block"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium">
                      {describeUserAgent(s.userAgent)}
                      {current && <Badge variant="success">This device</Badge>}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      IP {s.ipAddress ?? "unknown"} · signed in {fmt(s.createdAt)} · last active{" "}
                      {fmt(s.lastActiveAt)}
                    </p>
                  </div>
                  <InlineAction
                    action={revokeSessionAction}
                    fields={{ sessionId: s.id }}
                    label={current ? "Sign out" : "Revoke"}
                    pendingLabel="Signing out…"
                  />
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
