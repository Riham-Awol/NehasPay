"use client";

import { useActionState } from "react";
import { acceptInvitationAction } from "@/lib/actions/auth.actions";
import { FormMessage } from "./form-message";
import { SubmitButton } from "./submit-button";

export function AcceptInvitationForm({ token }) {
  const [state, formAction] = useActionState(acceptInvitationAction, null);
  return (
    <form action={formAction} className="space-y-4">
      {state?.message && <FormMessage message={state.message} variant="destructive" />}
      <input type="hidden" name="token" value={token} />
      <SubmitButton className="w-full" variant="brand" pendingLabel="Joining…">
        Accept invitation
      </SubmitButton>
    </form>
  );
}
