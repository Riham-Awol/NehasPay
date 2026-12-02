"use client";

import { Plus } from "lucide-react";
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
import { addReceivingAccountAction } from "@/lib/actions/business.actions";
import { RECEIVING_ACCOUNT_TYPES } from "@/lib/config/reference-data";

export function AddReceivingAccountDialog() {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(addReceivingAccountAction, null);
  const e = state?.fieldErrors ?? {};

  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus /> Add account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add receiving account</DialogTitle>
          <DialogDescription>
            A bank account or wallet where this business receives customer payments.
          </DialogDescription>
        </DialogHeader>
        <form action={formAction} noValidate className="space-y-4">
          {!state?.ok && <ActionResult state={state} />}
          <SelectField
            id="type"
            label="Account type"
            options={RECEIVING_ACCOUNT_TYPES}
            defaultValue="BANK_ACCOUNT"
            error={e.type?.[0]}
          />
          <FormField
            id="providerName"
            label="Bank or wallet provider"
            error={e.providerName?.[0]}
          />
          <FormField id="accountName" label="Account holder name" error={e.accountName?.[0]} />
          <FormField
            id="accountNumber"
            label="Account / wallet number"
            inputMode="numeric"
            error={e.accountNumber?.[0]}
          />
          <div className="flex justify-end">
            <SubmitButton pendingLabel="Adding…">Add account</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
