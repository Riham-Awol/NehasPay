"use client";

import { ShieldCheck } from "lucide-react";
import { useActionState } from "react";
import { FormField } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { submitReceiptAction } from "@/lib/actions/receipt.actions";

export function SubmitReceiptForm({ receiptId, defaults, receivingAccounts, blocked }) {
  const [state, formAction] = useActionState(submitReceiptAction, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="receiptId" value={receiptId} />
      {state && !state.ok && <FormMessage variant="destructive" message={state.message} />}
      {blocked && <FormMessage variant="warning" message={blocked} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="expectedAmount"
          label="Order amount you expect"
          inputMode="decimal"
          defaultValue={defaults.expectedAmount}
          hint="Prefilled from the receipt — confirm it matches your order."
          error={e.expectedAmount?.[0]}
        />
        <SelectField
          id="receivingAccountId"
          label="Expected receiving account"
          placeholder="Select an account"
          defaultValue=""
          options={receivingAccounts}
          error={e.receivingAccountId?.[0]}
        />
        <FormField
          id="externalOrderId"
          label="External order ID"
          placeholder="e.g. INV-2041"
          error={e.externalOrderId?.[0]}
        />
        <FormField
          id="customerReference"
          label="Customer reference (optional)"
          defaultValue={defaults.customerReference}
          error={e.customerReference?.[0]}
        />
      </div>
      <div className="flex justify-end">
        <SubmitButton
          variant="brand"
          pendingLabel="Checking with provider…"
          disabled={Boolean(blocked)}
        >
          <ShieldCheck /> Verify with provider
        </SubmitButton>
      </div>
    </form>
  );
}
