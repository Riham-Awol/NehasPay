"use client";

import { useActionState } from "react";
import { FormField } from "@/components/forms/form-field";
import { ActionResult } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { updateBusinessProfileAction } from "@/lib/actions/business.actions";
import { BUSINESS_TYPES, INDUSTRIES } from "@/lib/config/reference-data";

export function BusinessProfileForm({ business, canEdit }) {
  const [state, formAction] = useActionState(updateBusinessProfileAction, null);
  const e = state?.fieldErrors ?? {};
  const field = (id) => ({ id, error: e[id]?.[0], disabled: !canEdit });

  return (
    <form action={formAction} noValidate className="space-y-6">
      <ActionResult state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Business name" defaultValue={business.name} {...field("businessName")} />
        <FormField
          label="Registered legal name"
          defaultValue={business.legalName ?? ""}
          {...field("legalName")}
        />
        <SelectField
          label="Legal structure"
          options={BUSINESS_TYPES}
          defaultValue={business.businessType}
          {...field("businessType")}
        />
        <SelectField
          label="Industry"
          options={INDUSTRIES}
          defaultValue={business.industry}
          {...field("industry")}
        />
        <FormField
          label="Business email"
          type="email"
          defaultValue={business.email}
          {...field("businessEmail")}
        />
        <FormField label="Phone" type="tel" defaultValue={business.phone} {...field("phone")} />
        <FormField
          label="Website"
          type="url"
          defaultValue={business.website ?? ""}
          {...field("website")}
        />
        <FormField label="Tax ID / TIN" defaultValue={business.taxId ?? ""} {...field("taxId")} />
        <FormField
          label="Address"
          defaultValue={business.addressLine ?? ""}
          {...field("addressLine")}
        />
        <FormField label="City" defaultValue={business.city ?? ""} {...field("city")} />
      </div>
      {canEdit && (
        <div className="flex justify-end">
          <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
        </div>
      )}
    </form>
  );
}
