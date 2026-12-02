"use client";

import { useActionState } from "react";
import { resetPasswordAction } from "@/lib/actions/auth.actions";
import { FormMessage } from "./form-message";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";

export function ResetPasswordForm({ token }) {
  const [state, formAction] = useActionState(resetPasswordAction, null);
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={formAction} noValidate className="space-y-5">
      {state?.message && <FormMessage message={state.message} variant="destructive" />}
      <input type="hidden" name="token" value={token} />
      <PasswordField
        id="password"
        label="New password"
        autoComplete="new-password"
        hint="At least 10 characters with upper- and lowercase letters and a number."
        error={errors.password?.[0] ?? errors.token?.[0]}
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm new password"
        autoComplete="new-password"
        error={errors.confirmPassword?.[0]}
      />
      <SubmitButton className="w-full" variant="brand" pendingLabel="Saving…">
        Set new password
      </SubmitButton>
    </form>
  );
}
