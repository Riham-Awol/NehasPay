"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { FormField } from "@/components/forms/form-field";
import { PasswordField } from "@/components/forms/password-field";
import { SelectField } from "@/components/forms/select-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  BUSINESS_TYPES,
  COUNTRIES,
  CURRENCIES,
  INDUSTRIES,
  PLANS,
  RECEIVING_ACCOUNT_TYPES,
} from "@/lib/config/reference-data";
import { cn } from "@/lib/utils";

/** Each step renders controlled fields: ({ data, update, errors }) => JSX */

const bind = (data, update, errors, key) => ({
  id: key,
  value: data[key] ?? "",
  onChange: (e) => update({ [key]: e.target.value }),
  error: errors[key],
});

function ChoiceCards({
  name,
  options,
  value,
  onChange,
  error,
  columns = "sm:grid-cols-2",
  render,
}) {
  return (
    <div>
      <div
        role="radiogroup"
        aria-invalid={error ? true : undefined}
        className={cn("grid gap-3", columns)}
      >
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={o.value}
              className={cn(
                "bg-card has-[:focus-visible]:outline-ring hover:border-brand/50 relative flex cursor-pointer rounded-lg border p-4 transition-colors has-[:focus-visible]:outline-2",
                checked && "border-brand bg-brand-soft/40 ring-brand ring-1",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <div className="flex-1">
                {render ? render(o) : <span className="text-sm font-medium">{o.label}</span>}
              </div>
              {checked && <Check className="text-brand size-4 shrink-0" aria-hidden="true" />}
            </label>
          );
        })}
      </div>
      {error && <p className="text-destructive mt-2 text-xs font-medium">{error}</p>}
    </div>
  );
}

export function AccountStep({ data, update, errors }) {
  return (
    <div className="space-y-5">
      <FormField
        label="Full name"
        autoComplete="name"
        placeholder="Abebe Kebede"
        {...bind(data, update, errors, "name")}
      />
      <FormField
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        {...bind(data, update, errors, "email")}
      />
      <PasswordField
        label="Password"
        autoComplete="new-password"
        hint="At least 10 characters with upper- and lowercase letters and a number."
        {...bind(data, update, errors, "password")}
      />
      <PasswordField
        label="Confirm password"
        autoComplete="new-password"
        {...bind(data, update, errors, "confirmPassword")}
      />
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <Checkbox
            id="acceptTerms"
            checked={data.acceptTerms === true}
            onCheckedChange={(v) => update({ acceptTerms: v === true })}
            className="mt-0.5"
            aria-invalid={errors.acceptTerms ? true : undefined}
          />
          <Label htmlFor="acceptTerms" className="text-muted-foreground leading-snug font-normal">
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="text-brand font-medium hover:underline">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              className="text-brand font-medium hover:underline"
            >
              Privacy Policy
            </Link>
            .
          </Label>
        </div>
        {errors.acceptTerms && (
          <p className="text-destructive text-xs font-medium">{errors.acceptTerms}</p>
        )}
      </div>
    </div>
  );
}

export function BusinessNameStep({ data, update, errors }) {
  return (
    <div className="space-y-5">
      <FormField
        label="Business name"
        autoComplete="organization"
        placeholder="Abebe Trading"
        hint="The name your customers know you by."
        {...bind(data, update, errors, "businessName")}
      />
      <FormField
        label="Registered legal name (optional)"
        placeholder="Abebe Trading PLC"
        {...bind(data, update, errors, "legalName")}
      />
    </div>
  );
}

export function BusinessTypeStep({ data, update, errors }) {
  return (
    <div className="space-y-5">
      <SelectField
        label="Legal structure"
        options={BUSINESS_TYPES}
        placeholder="Select a business type"
        {...bind(data, update, errors, "businessType")}
      />
      <SelectField
        label="Industry"
        options={INDUSTRIES}
        placeholder="Select an industry"
        {...bind(data, update, errors, "industry")}
      />
    </div>
  );
}

export function CountryStep({ data, update, errors }) {
  return (
    <SelectField
      id="country"
      label="Country of operation"
      hint="Sets your default currency and timezone. PaySure launches first in Ethiopia."
      options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
      value={data.country}
      error={errors.country}
      onChange={(e) => {
        const country = COUNTRIES.find((c) => c.code === e.target.value);
        update({
          country: e.target.value,
          ...(data.currencyTouched ? {} : { currency: country?.currency ?? data.currency }),
        });
      }}
    />
  );
}

export function CurrencyStep({ data, update, errors }) {
  return (
    <SelectField
      id="currency"
      label="Default currency"
      hint="Used for reporting. You can verify payments in other currencies later."
      options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} — ${c.name}` }))}
      value={data.currency}
      error={errors.currency}
      onChange={(e) => update({ currency: e.target.value, currencyTouched: true })}
    />
  );
}

export function ContactStep({ data, update, errors }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <FormField
        className="sm:col-span-2"
        label="Business email"
        type="email"
        autoComplete="email"
        placeholder="finance@company.com"
        {...bind(data, update, errors, "businessEmail")}
      />
      <FormField
        label="Phone"
        type="tel"
        autoComplete="tel"
        placeholder="+251 911 234 567"
        {...bind(data, update, errors, "phone")}
      />
      <FormField
        label="Website (optional)"
        type="url"
        placeholder="https://company.com"
        {...bind(data, update, errors, "website")}
      />
      <FormField
        className="sm:col-span-2"
        label="Address (optional)"
        autoComplete="street-address"
        placeholder="Bole Road, Building 12"
        {...bind(data, update, errors, "addressLine")}
      />
      <FormField
        label="City (optional)"
        autoComplete="address-level2"
        placeholder="Addis Ababa"
        {...bind(data, update, errors, "city")}
      />
      <FormField
        label="Tax ID / TIN (optional)"
        placeholder="0012345678"
        {...bind(data, update, errors, "taxId")}
      />
    </div>
  );
}

export function ReceivingStep({ data, update, errors }) {
  return (
    <div className="space-y-5">
      <ChoiceCards
        name="addReceivingAccount"
        value={data.addReceivingAccount ? "yes" : "no"}
        onChange={(v) => update({ addReceivingAccount: v === "yes" })}
        options={[
          {
            value: "yes",
            label: "Add a receiving account now",
            hint: "Where customers send payments",
          },
          { value: "no", label: "Skip for now", hint: "You can add accounts later" },
        ]}
        render={(o) => (
          <>
            <span className="block text-sm font-medium">{o.label}</span>
            <span className="text-muted-foreground text-xs">{o.hint}</span>
          </>
        )}
      />
      {data.addReceivingAccount && (
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            id="raType"
            label="Account type"
            options={RECEIVING_ACCOUNT_TYPES}
            value={data.raType}
            onChange={(e) => update({ raType: e.target.value })}
            error={errors["receivingAccount.type"]}
          />
          <FormField
            id="raProvider"
            label="Bank or wallet provider"
            placeholder="e.g. your bank's name"
            value={data.raProvider ?? ""}
            onChange={(e) => update({ raProvider: e.target.value })}
            error={errors["receivingAccount.providerName"]}
          />
          <FormField
            id="raName"
            label="Account holder name"
            value={data.raName ?? ""}
            onChange={(e) => update({ raName: e.target.value })}
            error={errors["receivingAccount.accountName"]}
          />
          <FormField
            id="raNumber"
            label="Account / wallet number"
            inputMode="numeric"
            value={data.raNumber ?? ""}
            onChange={(e) => update({ raNumber: e.target.value })}
            error={errors["receivingAccount.accountNumber"]}
          />
        </div>
      )}
      {errors.receivingAccount && (
        <p className="text-destructive text-xs font-medium">{errors.receivingAccount}</p>
      )}
    </div>
  );
}

export function PlanStep({ data, update, errors }) {
  return (
    <ChoiceCards
      name="plan"
      columns="sm:grid-cols-3"
      value={data.plan}
      onChange={(plan) => update({ plan })}
      error={errors.plan}
      options={PLANS}
      render={(p) => (
        <div>
          <p className="text-navy-950 font-semibold">{p.label}</p>
          <p className="text-brand mt-0.5 text-sm font-medium">{p.price}</p>
          <p className="text-muted-foreground mt-2 text-xs">{p.summary}</p>
          <ul className="mt-3 space-y-1">
            {p.features.map((f) => (
              <li key={f} className="text-muted-foreground text-xs">
                • {f}
              </li>
            ))}
          </ul>
        </div>
      )}
    />
  );
}

export const STEP_COMPONENTS = {
  account: AccountStep,
  "business-name": BusinessNameStep,
  "business-type": BusinessTypeStep,
  country: CountryStep,
  currency: CurrencyStep,
  contact: ContactStep,
  receiving: ReceivingStep,
  plan: PlanStep,
};

export const STEP_DESCRIPTIONS = {
  account: "Create your personal login. You'll verify your email next.",
  "business-name": "What's the name of the business you're setting up?",
  "business-type": "Tell us how your business is structured.",
  country: "Where does your business operate?",
  currency: "Choose the currency you report in.",
  contact: "How can PaySure and your customers reach the business?",
  receiving: "Where does your business receive customer payments? This is optional.",
  plan: "Choose a plan. Billing starts only when it launches — no card required.",
};
