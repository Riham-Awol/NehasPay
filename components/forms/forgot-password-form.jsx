"use client";

import { useActionState } from "react";
import { forgotPasswordAction } from "@/lib/actions/auth.actions";
import { FormField } from "./form-field";
import { ActionResult } from "./form-message";
import { SubmitButton } from "./submit-button";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, null);
  return (
    <form action={formAction} noValidate className="space-y-5">
      <ActionResult state={state} />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        required
        defaultValue={state?.values?.email}
        error={state?.fieldErrors?.email?.[0]}
      />
      <SubmitButton className="w-full" variant="brand" pendingLabel="Sending…">
        Send reset link
      </SubmitButton>
    </form>
  );
}
