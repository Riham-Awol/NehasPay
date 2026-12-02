import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { ForgotPasswordForm } from "@/components/forms/forgot-password-form";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeader
        title="Forgot your password?"
        description="Enter your email and we'll send you a link to choose a new one."
      />
      <ForgotPasswordForm />
      <p className="text-muted-foreground mt-8 text-center text-sm">
        Remembered it?{" "}
        <Link href="/login" className="text-brand font-medium hover:underline">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
