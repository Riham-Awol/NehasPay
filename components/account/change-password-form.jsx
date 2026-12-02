"use client";

import { useActionState, useEffect, useRef } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { PasswordField } from "@/components/forms/password-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { changePasswordAction } from "@/lib/actions/account.actions";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, null);
  const ref = useRef(null);
  const e = state?.fieldErrors ?? {};
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} noValidate className="space-y-5">
      <ActionResult state={state} />
      <PasswordField
        id="currentPassword"
        label="Current password"
        autoComplete="current-password"
        error={e.currentPassword?.[0]}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <PasswordField
          id="password"
          label="New password"
          autoComplete="new-password"
          error={e.password?.[0]}
          hint="At least 10 characters with upper- and lowercase letters and a number."
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          error={e.confirmPassword?.[0]}
        />
      </div>
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Updating…">Change password</SubmitButton>
      </div>
    </form>
  );
}
