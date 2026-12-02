import Link from "next/link";
import { redirect } from "next/navigation";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { RegisterFlow } from "@/components/onboarding/register-flow";
import { Button } from "@/components/ui/button";
import { getCurrentSession } from "@/lib/auth/session";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }) {
  const { invite } = await searchParams;
  if (typeof invite === "string" && invite) redirect(`/invite/${encodeURIComponent(invite)}`);
  if (await getCurrentSession()) redirect("/onboarding");

  return (
    <OnboardingShell
      title="Create your PaySure account"
      description="Set up your login and your business in a few short steps."
      headerAction={
        <Button variant="ghost" asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      }
    >
      <RegisterFlow />
    </OnboardingShell>
  );
}
