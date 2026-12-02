"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerInvitedAction } from "@/lib/actions/auth.actions";
import { FormField } from "./form-field";
import { FormMessage } from "./form-message";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";

export function InvitedRegisterForm({ token, email }) {
  const [state, formAction] = useActionState(registerInvitedAction, null);
  const errors = state?.fieldErrors ?? {};
  return (
    <form action={formAction} noValidate className="space-y-5">
      {state?.message && <FormMessage message={state.message} variant="destructive" />}
      <input type="hidden" name="token" value={token} />
      <div className="space-y-2">
        <Label htmlFor="invited-email">Email</Label>
        <Input id="invited-email" value={email} readOnly disabled />
      </div>
      <FormField
        id="name"
        label="Full name"
        autoComplete="name"
        defaultValue={state?.values?.name}
        error={errors.name?.[0]}
      />
      <PasswordField
        id="password"
        label="Password"
        autoComplete="new-password"
        hint="At least 10 characters with upper- and lowercase letters and a number."
        error={errors.password?.[0]}
      />
      <PasswordField
        id="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        error={errors.confirmPassword?.[0]}
      />
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id="acceptTerms"
            name="acceptTerms"
            className="mt-0.5"
            aria-invalid={errors.acceptTerms ? true : undefined}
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
          <p className="text-destructive text-xs font-medium">{errors.acceptTerms[0]}</p>
        )}
      </div>
      <SubmitButton className="w-full" variant="brand" pendingLabel="Joining…">
        Create account &amp; join
      </SubmitButton>
    </form>
  );
}
