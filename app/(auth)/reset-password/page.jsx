import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { ResetPasswordForm } from "@/components/forms/reset-password-form";
import { FormMessage } from "@/components/forms/form-message";

export const metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 20) {
    return (
      <>
        <AuthHeader title="Invalid reset link" />
        <FormMessage
          variant="destructive"
          message="This password reset link is invalid. Please request a new one."
        />
        <Link
          href="/forgot-password"
          className="text-brand mt-6 inline-block text-sm font-medium hover:underline"
        >
          Request a new link
        </Link>
      </>
    );
  }
  return (
    <>
      <AuthHeader
        title="Choose a new password"
        description="After saving, you'll be signed out everywhere and can sign in with the new password."
      />
      <ResetPasswordForm token={token} />
    </>
  );
}
