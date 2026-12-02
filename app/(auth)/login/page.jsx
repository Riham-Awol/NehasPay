import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { LoginForm } from "@/components/forms/login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <AuthHeader title="Welcome back" description="Sign in to your PaySure workspace." />
      <LoginForm />
      <p className="text-muted-foreground mt-8 text-center text-sm">
        New to PaySure?{" "}
        <Link href="/register" className="text-brand font-medium hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
