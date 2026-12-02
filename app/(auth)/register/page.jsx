import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { RegisterForm } from "@/components/forms/register-form";

export const metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeader
        title="Create your account"
        description="Set up a workspace for your business in a few minutes."
      />
      <RegisterForm />
      <p className="text-muted-foreground mt-8 text-center text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-brand font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
