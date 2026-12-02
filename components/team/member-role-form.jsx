"use client";

import { useActionState } from "react";
import { Select } from "@/components/ui/select";
import { changeMemberRoleAction } from "@/lib/actions/team.actions";

/** Changing the select submits immediately. */
export function MemberRoleForm({ membershipId, currentRoleKey, roles, memberName }) {
  const [state, formAction, pending] = useActionState(changeMemberRoleAction, null);
  return (
    <form action={formAction}>
      <input type="hidden" name="membershipId" value={membershipId} />
      <Select
        name="roleKey"
        defaultValue={currentRoleKey}
        disabled={pending}
        aria-label={`Role for ${memberName}`}
        className="h-9 min-w-40"
        onChange={(e) => e.currentTarget.form.requestSubmit()}
      >
        {roles.map((r) => (
          <option key={r.key} value={r.key}>
            {r.name}
          </option>
        ))}
      </Select>
      {state && !state.ok && (
        <p role="alert" className="text-destructive mt-1 text-xs">
          {state.message}
        </p>
      )}
      {state?.ok && (
        <span role="status" className="sr-only">
          {state.message}
        </span>
      )}
    </form>
  );
}
