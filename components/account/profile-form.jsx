"use client";

import { useActionState } from "react";
import { FormField } from "@/components/forms/form-field";
import { ActionResult } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileAction } from "@/lib/actions/account.actions";

export function ProfileForm({ user }) {
  const [state, formAction] = useActionState(updateProfileAction, null);
  return (
    <form action={formAction} className="space-y-5">
      <ActionResult state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="name"
          label="Full name"
          defaultValue={user.name}
          error={state?.fieldErrors?.name?.[0]}
        />
        <div className="space-y-2">
          <Label htmlFor="account-email">Email</Label>
          <Input id="account-email" value={user.email} disabled readOnly />
        </div>
      </div>
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Saving…">Save profile</SubmitButton>
      </div>
    </form>
  );
}
