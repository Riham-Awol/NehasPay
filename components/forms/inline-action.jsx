"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SubmitButton } from "./submit-button";

/**
 * A one-button server-action form with hidden fields, optional confirmation
 * dialog, and inline error display. Used for row actions (remove, revoke…).
 */
export function InlineAction({
  action,
  fields = {},
  label,
  pendingLabel,
  variant = "outline",
  size = "sm",
  confirm,
  icon,
  className,
}) {
  const [state, formAction] = useActionState(action, null);
  const [open, setOpen] = useState(false);

  const hidden = Object.entries(fields).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));

  const error = state && !state.ok && state.message && (
    <p role="alert" className="text-destructive mt-1 text-xs">
      {state.message}
    </p>
  );

  if (!confirm) {
    return (
      <form action={formAction} className={className}>
        {hidden}
        <SubmitButton variant={variant} size={size} pendingLabel={pendingLabel}>
          {icon}
          {label}
        </SubmitButton>
        {error}
      </form>
    );
  }

  return (
    <div className={className}>
      <Dialog open={open} onOpenChange={setOpen}>
        <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
          {icon}
          {label}
        </Button>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm.title}</DialogTitle>
            <DialogDescription>{confirm.description}</DialogDescription>
          </DialogHeader>
          <form
            action={async (formData) => {
              await formAction(formData);
              setOpen(false);
            }}
          >
            {hidden}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <SubmitButton variant="destructive" pendingLabel={pendingLabel}>
                {confirm.confirmLabel ?? label}
              </SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {error}
    </div>
  );
}
