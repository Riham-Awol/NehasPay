"use client";

import { Ban } from "lucide-react";
import { useActionState, useState } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { dismissReceiptAction } from "@/lib/actions/receipt.actions";

export function DismissForm({ receiptId }) {
  const [state, formAction] = useActionState(dismissReceiptAction, null);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full"
        onClick={() => setOpen(true)}
      >
        <Ban /> Dismiss receipt
      </Button>
    );
  }
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="receiptId" value={receiptId} />
      <Label htmlFor="dismiss-reason" className="text-xs">
        Reason for dismissing
      </Label>
      <textarea
        id="dismiss-reason"
        name="reason"
        rows={3}
        required
        maxLength={500}
        placeholder="e.g. Not a payment receipt"
        className="border-input bg-background focus-visible:border-ring focus-visible:outline-ring/40 w-full rounded-md border px-3 py-2 text-sm shadow-xs focus-visible:outline-2"
      />
      <ActionResult state={state} />
      <SubmitButton variant="destructive" size="sm" className="w-full" pendingLabel="Dismissing…">
        Dismiss receipt
      </SubmitButton>
    </form>
  );
}
