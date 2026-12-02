"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { registerAction } from "@/lib/auth/actions";
import { FormField } from "./form-field";
import { FormMessage } from "./form-message";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";

const initialState = { ok: false };

export function RegisterForm() {
  const [state, formAction] = useActionState(registerAction, initialState);
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} noValidate className="space-y-5">
      <FormMessage message={state.message} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="name"
          label="Full name"
          autoComplete="name"
          placeholder="Abebe Kebede"
          defaultValue={values.name}
          required
          error={errors.name?.[0]}
        />
        <FormField
          id="organizationName"
          label="Business name"
          autoComplete="organization"
          placeholder="Your company"
          defaultValue={values.organizationName}
          required
          error={errors.organizationName?.[0]}
        />
      </div>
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
        autoComplete="new-password"
        required
        hint="At least 10 characters with upper- and lowercase letters and a number."
        error={errors.password?.[0]}
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.[0]}
      />
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id="acceptTerms"
            name="acceptTerms"
            className="mt-0.5"
            aria-invalid={errors.acceptTerms ? true : undefined}
            aria-describedby={errors.acceptTerms ? "acceptTerms-error" : undefined}
          />
          <Label htmlFor="acceptTerms" className="text-muted-foreground leading-snug font-normal">
            I agree to the{" "}
            <Link href="/terms" className="text-brand font-medium hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-brand font-medium hover:underline">
              Privacy Policy
            </Link>
            .
          </Label>
        </div>
        {errors.acceptTerms && (
          <p id="acceptTerms-error" className="text-destructive text-xs font-medium">
            {errors.acceptTerms[0]}
          </p>
        )}
      </div>
      <SubmitButton className="w-full" variant="brand" pendingLabel="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
