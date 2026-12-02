import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { LoginForm } from "@/components/forms/login-form";
import { getCurrentSession } from "@/lib/auth/session";
import { safeRedirectPath } from "@/lib/validation/auth";

export const metadata = { title: "Sign in" };

const NOTICES = {
  verified: "Email verified. You can now sign in.",
  reset: "Password updated. Sign in with your new password.",
  signedOut: "You've been signed out.",
};

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? safeRedirectPath(params.next, "") : "";
  if (await getCurrentSession()) redirect(next || "/dashboard");
  const notice = Object.entries(NOTICES).find(([key]) => params[key])?.[1];

  return (
    <>
      <AuthHeader title="Welcome back" description="Sign in to your PaySure workspace." />
      <LoginForm next={next} notice={notice} />
      <p className="text-muted-foreground mt-8 text-center text-sm">
        New to PaySure?{" "}
        <Link href="/register" className="text-brand font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
