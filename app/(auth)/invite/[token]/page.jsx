import { MailWarning, Users } from "lucide-react";
import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { AcceptInvitationForm } from "@/components/forms/accept-invitation-form";
import { FormMessage } from "@/components/forms/form-message";
import { InvitedRegisterForm } from "@/components/forms/invited-register-form";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth.actions";
import { getCurrentSession } from "@/lib/auth/session";
import { getInvitationPreview } from "@/services/team.service";

export const metadata = { title: "Invitation" };
export const dynamic = "force-dynamic";

export default async function InvitePage({ params }) {
  const { token } = await params;
  const [invitation, current] = await Promise.all([
    getInvitationPreview(token),
    getCurrentSession(),
  ]);

  if (!invitation) {
    return (
      <>
        <AuthHeader title="Invitation unavailable" />
        <FormMessage
          variant="destructive"
          message="This invitation is invalid, has expired or has already been used. Ask the business to send a new one."
        />
        <Button variant="outline" className="mt-6 w-full" asChild>
          <Link href="/login">Go to sign in</Link>
        </Button>
      </>
    );
  }

  const intro = (
    <div className="bg-surface mb-6 flex items-start gap-3 rounded-lg border p-4">
      <Users className="text-brand mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p className="text-sm">
        {invitation.inviterName ? <strong>{invitation.inviterName}</strong> : "You"} invited you to
        join <strong>{invitation.businessName}</strong> as <strong>{invitation.roleName}</strong>.
      </p>
    </div>
  );
  const nextPath = `/invite/${encodeURIComponent(token)}`;

  if (current) {
    const matches = current.user.email.toLowerCase() === invitation.email.toLowerCase();
    return (
      <>
        <AuthHeader title={`Join ${invitation.businessName}`} />
        {intro}
        {matches ? (
          <AcceptInvitationForm token={token} />
        ) : (
          <>
            <FormMessage variant="warning">
              <span className="flex gap-2">
                <MailWarning className="size-4 shrink-0" aria-hidden="true" />
                This invitation was sent to {invitation.email}, but you&apos;re signed in as{" "}
                {current.user.email}.
              </span>
            </FormMessage>
            <form action={logoutAction} className="mt-4">
              <Button type="submit" variant="outline" className="w-full">
                Sign out and switch account
              </Button>
            </form>
          </>
        )}
      </>
    );
  }

  if (invitation.accountExists) {
    return (
      <>
        <AuthHeader
          title={`Join ${invitation.businessName}`}
          description={`Sign in as ${invitation.email} to accept.`}
        />
        {intro}
        <Button variant="brand" className="w-full" asChild>
          <Link href={`/login?next=${encodeURIComponent(nextPath)}`}>Sign in to accept</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeader
        title={`Join ${invitation.businessName}`}
        description="Create your account to accept the invitation."
      />
      {intro}
      <InvitedRegisterForm token={token} email={invitation.email} />
    </>
  );
}
