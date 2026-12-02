"use client";

import { useActionState } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { updateBusinessSettingsAction } from "@/lib/actions/business.actions";
import { COUNTRIES, CURRENCIES, TIMEZONES } from "@/lib/config/reference-data";

export function BusinessSettingsForm({ business, canEdit }) {
  const [state, formAction] = useActionState(updateBusinessSettingsAction, null);
  const e = state?.fieldErrors ?? {};
  return (
    <form action={formAction} className="space-y-5">
      <ActionResult state={state} />
      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField
          id="country"
          label="Country"
          disabled={!canEdit}
          defaultValue={business.country}
          error={e.country?.[0]}
          options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
        />
        <SelectField
          id="currency"
          label="Reporting currency"
          disabled={!canEdit}
          defaultValue={business.currency}
          error={e.currency?.[0]}
          options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} — ${c.name}` }))}
        />
        <SelectField
          id="timezone"
          label="Timezone"
          disabled={!canEdit}
          defaultValue={business.timezone}
          error={e.timezone?.[0]}
          options={TIMEZONES.map((t) => ({ value: t, label: t }))}
        />
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
        </div>
      )}
    </form>
  );
}
