"use client";

import { useActionState } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { revokeOtherSessionsAction } from "@/lib/actions/account.actions";

export function SignOutOthers({ hasOthers }) {
  const [state, formAction] = useActionState(revokeOtherSessionsAction, null);
  return (
    <form action={formAction} className="space-y-3">
      <ActionResult state={state} />
      <SubmitButton variant="outline" size="sm" pendingLabel="Signing out…" disabled={!hasOthers}>
        Sign out all other sessions
      </SubmitButton>
    </form>
  );
}
