"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ResendVerificationForm } from "@/components/forms/resend-verification-form";
import { registerAction } from "@/lib/actions/auth.actions";
import { OnboardingWizard } from "./onboarding-wizard";

export function RegisterFlow() {
  const [registeredEmail, setRegisteredEmail] = useState(null);

  if (registeredEmail) {
    return (
      <div className="mx-auto max-w-md text-center" role="status">
        <div className="bg-brand-soft text-brand mx-auto mb-5 flex size-14 items-center justify-center rounded-full">
          <MailCheck className="size-7" aria-hidden="true" />
        </div>
        <h2 className="text-navy-950 text-2xl font-semibold tracking-tight">Check your email</h2>
        <p className="text-muted-foreground mt-3 text-sm">
          We sent a verification link to{" "}
          <strong className="text-foreground">{registeredEmail}</strong>. Open it to activate your
          account, then sign in. The link expires in 24 hours.
        </p>
        <div className="mt-8 text-left">
          <ResendVerificationForm email={registeredEmail} />
        </div>
        <p className="text-muted-foreground mt-6 text-sm">
          Already verified?{" "}
          <Link href="/login" className="text-brand font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <OnboardingWizard
      mode="register"
      action={registerAction}
      onSuccess={(r) => setRegisteredEmail(r.email)}
    />
  );
}
