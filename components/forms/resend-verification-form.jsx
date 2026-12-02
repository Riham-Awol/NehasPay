"use client";

import { useActionState } from "react";
import { resendVerificationAction } from "@/lib/actions/auth.actions";
import { ActionResult } from "./form-message";
import { SubmitButton } from "./submit-button";

export function ResendVerificationForm({ email }) {
  const [state, formAction] = useActionState(resendVerificationAction, null);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="email" value={email} />
      <ActionResult state={state} />
      <SubmitButton variant="outline" className="w-full" pendingLabel="Sending…">
        Resend verification email
      </SubmitButton>
    </form>
  );
}
