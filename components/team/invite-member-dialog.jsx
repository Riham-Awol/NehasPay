"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { FormField } from "@/components/forms/form-field";
import { ActionResult } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { inviteMemberAction } from "@/lib/actions/team.actions";

/** @param {{ roles: Array<{ key: string, name: string, description: string }> }} props  roles the inviter may assign */
export function InviteMemberDialog({ roles }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(inviteMemberAction, null);
  const [roleKey, setRoleKey] = useState(roles.at(-1)?.key ?? "");
  const e = state?.fieldErrors ?? {};
  const selected = roles.find((r) => r.key === roleKey);

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  return (
    <>
      {state?.ok && (
        <span className="sr-only" role="status">
          {state.message}
        </span>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="brand">
            <UserPlus /> Invite member
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite a team member</DialogTitle>
            <DialogDescription>
              They&apos;ll get an email with a link that expires in 7 days.
            </DialogDescription>
          </DialogHeader>
          <form action={formAction} noValidate className="space-y-4">
            {!state?.ok && <ActionResult state={state} />}
            <FormField
              id="email"
              label="Email address"
              type="email"
              placeholder="colleague@company.com"
              defaultValue={state?.values?.email}
              error={e.email?.[0]}
            />
            <SelectField
              id="roleKey"
              label="Role"
              value={roleKey}
              onChange={(ev) => setRoleKey(ev.target.value)}
              options={roles.map((r) => ({ value: r.key, label: r.name }))}
              hint={selected?.description}
              error={e.roleKey?.[0]}
            />
            <div className="flex justify-end">
              <SubmitButton variant="brand" pendingLabel="Sending…">
                Send invitation
              </SubmitButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
