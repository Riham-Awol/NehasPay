"use client";

import { Check, FlaskConical, Loader2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { FormField } from "@/components/forms/form-field";
import { FormMessage } from "@/components/forms/form-message";
import { SelectField } from "@/components/forms/select-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { submitVerificationAction } from "@/lib/actions/verification.actions";
import { SANDBOX_SCENARIOS, normalizeReference } from "@/lib/providers/catalogue";
import { cn } from "@/lib/utils";
import { OUTCOME_META } from "@/lib/verification/status";
import { validateVerificationRequest } from "@/lib/validation/verification";

/**
 * @param {{
 *   providers: Array<object & { available: boolean }>,
 *   receivingAccounts: Array<{ id: string, type: string, label: string }>,
 *   defaultCurrency: string,
 * }} props
 */
export function VerificationForm({ providers, receivingAccounts, defaultCurrency }) {
  const router = useRouter();
  const available = useMemo(() => providers.filter((p) => p.available), [providers]);
  const [values, setValues] = useState(() => {
    const first = available[0];
    return {
      providerCode: first?.code ?? "",
      transactionReference: "",
      expectedAmount: "",
      currency: first?.currencies.includes(defaultCurrency)
        ? defaultCurrency
        : (first?.currencies[0] ?? ""),
      receivingAccountId: "",
      externalOrderId: "",
      customerReference: "",
    };
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [pending, startTransition] = useTransition();

  const provider = available.find((p) => p.code === values.providerCode);
  const accounts = receivingAccounts.filter(
    (a) => !provider || provider.receiverTypes.includes(a.type),
  );
  const set = (patch) => setValues((v) => ({ ...v, ...patch }));
  const field = (key) => ({
    id: key,
    value: values[key],
    onChange: (e) => set({ [key]: e.target.value }),
    error: errors[key]?.[0],
  });

  function selectProvider(code) {
    const p = available.find((x) => x.code === code);
    set({
      providerCode: code,
      currency: p?.currencies.includes(values.currency)
        ? values.currency
        : (p?.currencies[0] ?? ""),
      receivingAccountId: "",
    });
    setErrors({});
  }

  function onSubmit(e) {
    e.preventDefault();
    setFormError(null);
    const check = validateVerificationRequest(values, { providers: available, receivingAccounts });
    if (!check.success) {
      setErrors(check.fieldErrors);
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await submitVerificationAction(values);
      if (result?.ok) {
        router.push(`/dashboard/verifications/${result.transactionId}?attempt=${result.attemptId}`);
        return;
      }
      setFormError(result?.message ?? "Something went wrong. Please try again.");
      if (result?.fieldErrors) setErrors(result.fieldErrors);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {formError && <FormMessage variant="destructive" message={formError} />}

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Payment provider</legend>
        <div role="radiogroup" aria-label="Payment provider" className="grid gap-3 sm:grid-cols-2">
          {providers.map((p) => {
            const checked = p.code === values.providerCode;
            return (
              <label
                key={p.code}
                className={cn(
                  "bg-card has-[:focus-visible]:outline-ring relative flex gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:outline-2",
                  p.available
                    ? "hover:border-brand/50 cursor-pointer"
                    : "cursor-not-allowed opacity-60",
                  checked && "border-brand bg-brand-soft/40 ring-brand ring-1",
                )}
              >
                <input
                  type="radio"
                  name="providerCode"
                  value={p.code}
                  checked={checked}
                  disabled={!p.available}
                  onChange={() => selectProvider(p.code)}
                  className="sr-only"
                />
                <span className="bg-brand-soft text-brand flex size-9 shrink-0 items-center justify-center rounded-md">
                  {p.availability === "sandbox" ? (
                    <FlaskConical className="size-4" />
                  ) : (
                    <ShieldCheck className="size-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {p.name}
                    {p.availability === "sandbox" && (
                      <Badge variant="outline" className="border-dashed">
                        Test data
                      </Badge>
                    )}
                    {!p.available && <Badge variant="secondary">Integration pending</Badge>}
                  </span>
                  <span className="text-muted-foreground mt-0.5 block text-xs">
                    {p.description}
                  </span>
                </span>
                {checked && <Check className="text-brand size-4 shrink-0" aria-hidden="true" />}
              </label>
            );
          })}
        </div>
        {errors.providerCode && (
          <p className="text-destructive text-xs font-medium">{errors.providerCode[0]}</p>
        )}
      </fieldset>

      {provider?.availability === "sandbox" && (
        <details className="group bg-surface rounded-lg border border-dashed p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            Sandbox test transaction IDs{" "}
            <span className="text-muted-foreground font-normal">
              — results are simulated, never real payments
            </span>
          </summary>
          <ul className="mt-3 space-y-2">
            {SANDBOX_SCENARIOS.map((s) => (
              <li key={s.digit} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <button
                  type="button"
                  className="bg-muted hover:bg-brand-soft rounded px-1.5 py-0.5 font-mono text-xs"
                  onClick={() => set({ transactionReference: s.example })}
                  aria-label={`Use test ID ${s.example}`}
                >
                  {s.example}
                </button>
                <span className="text-muted-foreground text-xs">
                  {OUTCOME_META[s.outcome].label} — {s.label}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          {...field("transactionReference")}
          label="Transaction ID"
          autoComplete="off"
          spellCheck={false}
          placeholder={provider?.transactionId?.example}
          hint={provider?.transactionId?.hint}
          inputMode="text"
          onBlur={(e) =>
            provider && set({ transactionReference: normalizeReference(provider, e.target.value) })
          }
          className="sm:col-span-2"
          inputClassName="font-mono uppercase"
        />
        <FormField
          {...field("expectedAmount")}
          label="Expected amount"
          inputMode="decimal"
          placeholder="1500.00"
          autoComplete="off"
        />
        <SelectField
          {...field("currency")}
          label="Currency"
          options={(provider?.currencies ?? []).map((c) => ({ value: c, label: c }))}
        />
        <SelectField
          {...field("receivingAccountId")}
          className="sm:col-span-2"
          label="Expected receiving account"
          placeholder={
            accounts.length
              ? "Select the account the customer paid into"
              : "No compatible receiving accounts"
          }
          options={accounts.map((a) => ({ value: a.id, label: a.label }))}
          hint={
            provider
              ? `${provider.name} pays into: ${provider.receiverTypes.map((t) => t.replace("_", " ").toLowerCase()).join(", ")}.`
              : undefined
          }
        />
        <FormField
          {...field("externalOrderId")}
          label="External order ID"
          placeholder="e.g. INV-2041"
          autoComplete="off"
          hint="Your order or invoice number for reconciliation."
        />
        <FormField
          {...field("customerReference")}
          label="Customer reference (optional)"
          placeholder="Name, phone or note"
          autoComplete="off"
        />
      </div>

      {receivingAccounts.length === 0 && (
        <FormMessage variant="warning">
          Add a receiving account in{" "}
          <Link href="/dashboard/business" className="font-medium underline">
            Business profile
          </Link>{" "}
          before verifying payments.
        </FormMessage>
      )}

      <div className="flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" asChild>
          <Link href="/dashboard/verifications">Cancel</Link>
        </Button>
        <Button type="submit" variant="brand" disabled={pending || !provider}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" /> Checking with provider…
            </>
          ) : (
            <>
              <ShieldCheck /> Verify payment
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
