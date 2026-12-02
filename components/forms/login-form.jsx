"use client";

import { useActionState } from "react";
import { loginAction } from "@/lib/auth/actions";
import { FormField } from "./form-field";
import { FormMessage } from "./form-message";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";

const initialState = { ok: false };

export function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} noValidate className="space-y-5">
      <FormMessage message={state.message} />
      <FormField
        id="email"
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        defaultValue={values.email}
        required
        error={errors.email?.[0]}
      />
      <PasswordField
        id="password"
        label="Password"
        autoComplete="current-password"
        required
        error={errors.password?.[0]}
      />
      <SubmitButton className="w-full" variant="brand" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}
