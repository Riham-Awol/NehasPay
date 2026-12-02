import { LogOut } from "lucide-react";
import Link from "next/link";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { NewBusinessFlow } from "@/components/onboarding/new-business-flow";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/lib/actions/auth.actions";
import { requireTenantContext } from "@/lib/auth/session";

export const metadata = { title: "Create a business" };

export default async function OnboardingPage() {
  const ctx = await requireTenantContext({ allowNoBusiness: true });
  const hasBusiness = ctx.businesses.length > 0;

  return (
    <OnboardingShell
      title={hasBusiness ? "Add another business" : `Welcome, ${ctx.user.name.split(" ")[0]}`}
      description={
        hasBusiness
          ? "Each business has its own team, settings and data. You can switch between them at any time."
          : "You're not a member of any business yet. Create one below, or ask a business owner to invite you."
      }
      headerAction={
        hasBusiness ? (
          <Button variant="ghost" asChild>
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        ) : (
          <form action={logoutAction}>
            <Button variant="ghost" type="submit">
              <LogOut /> Sign out
            </Button>
          </form>
        )
      }
    >
      <NewBusinessFlow />
    </OnboardingShell>
  );
}
