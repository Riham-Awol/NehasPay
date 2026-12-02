"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/lib/actions/auth.actions";
import { FormField } from "./form-field";
import { FormMessage } from "./form-message";
import { PasswordField } from "./password-field";
import { ResendVerificationForm } from "./resend-verification-form";
import { SubmitButton } from "./submit-button";

export function LoginForm({ next, notice }) {
  const [state, formAction] = useActionState(loginAction, { ok: false });
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <div className="space-y-5">
      {!state.message && notice && <FormMessage message={notice} variant="success" />}
      {state.message && <FormMessage message={state.message} variant="destructive" />}
      {state.code === "EMAIL_NOT_VERIFIED" && values.email && (
        <ResendVerificationForm email={values.email} />
      )}
      <form action={formAction} noValidate className="space-y-5">
        {next && <input type="hidden" name="next" value={next} />}
        <FormField
          id="email"
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          required
          defaultValue={values.email}
          error={errors.email?.[0]}
        />
        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          required
          error={errors.password?.[0]}
          labelAction={
            <Link
              href="/forgot-password"
              className="text-brand text-xs font-medium hover:underline"
            >
              Forgot password?
            </Link>
          }
        />
        <SubmitButton className="w-full" variant="brand" pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
    </div>
  );
}
