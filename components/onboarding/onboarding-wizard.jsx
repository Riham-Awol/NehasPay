"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { accountSchema } from "@/lib/validation/auth";
import { BUSINESS_STEPS } from "@/lib/validation/business";
import { Stepper } from "./stepper";
import { STEP_COMPONENTS, STEP_DESCRIPTIONS } from "./steps";

const ACCOUNT_STEP = { id: "account", title: "Your account", schema: accountSchema };

const STEP_FIELDS = {
  account: ["name", "email", "password", "confirmPassword", "acceptTerms"],
  "business-name": ["businessName", "legalName"],
  "business-type": ["businessType", "industry"],
  country: ["country"],
  currency: ["currency"],
  contact: ["businessEmail", "phone", "website", "addressLine", "city", "taxId"],
  receiving: ["addReceivingAccount", "receivingAccount"],
  plan: ["plan"],
};

const INITIAL = {
  acceptTerms: false,
  country: "ET",
  currency: "ETB",
  businessType: "",
  industry: "",
  addReceivingAccount: true,
  raType: "BANK_ACCOUNT",
  plan: "STARTER",
};

function stepInput(id, d) {
  if (id === "receiving") {
    return d.addReceivingAccount
      ? {
          addReceivingAccount: true,
          receivingAccount: {
            type: d.raType,
            providerName: d.raProvider ?? "",
            accountName: d.raName ?? "",
            accountNumber: d.raNumber ?? "",
          },
        }
      : { addReceivingAccount: false };
  }
  return Object.fromEntries(STEP_FIELDS[id].map((k) => [k, d[k] === "" ? undefined : d[k]]));
}

function issuesToErrors(issues) {
  const out = {};
  for (const issue of issues) {
    const key = issue.path.join(".");
    out[key] ??= issue.message;
  }
  return out;
}

/**
 * Multi-step onboarding. mode="register": 8 steps (account + business).
 * mode="business": steps 2–8 for a signed-in user adding a business.
 * Each step is validated client-side for fast feedback; the server action
 * re-validates the full payload.
 */
export function OnboardingWizard({ mode = "register", action, onSuccess }) {
  const steps = mode === "register" ? [ACCOUNT_STEP, ...BUSINESS_STEPS] : BUSINESS_STEPS;
  const [index, setIndex] = useState(0);
  const [data, setData] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [pending, startTransition] = useTransition();
  const headingRef = useRef(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [index]);

  const step = steps[index];
  const StepFields = STEP_COMPONENTS[step.id];
  const isLast = index === steps.length - 1;
  const update = (patch) => setData((d) => ({ ...d, ...patch }));

  function validate(s) {
    const result = s.schema.safeParse(stepInput(s.id, data));
    setErrors(result.success ? {} : issuesToErrors(result.error.issues));
    return result.success;
  }

  function buildPayload() {
    const business = Object.assign({}, ...BUSINESS_STEPS.map((s) => stepInput(s.id, data)));
    return mode === "register" ? { account: stepInput("account", data), business } : business;
  }

  function submit() {
    setFormError(null);
    startTransition(async () => {
      const result = await action(buildPayload());
      if (result?.ok) {
        onSuccess?.(result);
        return;
      }
      setFormError(result?.message ?? "Something went wrong. Please try again.");
      if (result?.fieldErrors) {
        const flat = Object.fromEntries(
          Object.entries(result.fieldErrors).map(([k, v]) => [k, v?.[0]]),
        );
        const target = steps.findIndex((s) => STEP_FIELDS[s.id].some((f) => f in flat));
        if (target >= 0) setIndex(target);
        setErrors(flat);
      }
    });
  }

  function onNext(e) {
    e.preventDefault();
    if (!validate(step)) return;
    if (isLast) submit();
    else setIndex((i) => i + 1);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <Stepper steps={steps} current={index} />
      <form onSubmit={onNext} noValidate className="min-w-0">
        <div className="mb-6">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-navy-950 text-xl font-semibold tracking-tight outline-none"
          >
            {step.title}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">{STEP_DESCRIPTIONS[step.id]}</p>
        </div>
        {formError && (
          <div className="mb-5">
            <FormMessage message={formError} variant="destructive" />
          </div>
        )}
        <StepFields data={data} update={update} errors={errors} />
        <div className="mt-8 flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setErrors({});
              setIndex((i) => i - 1);
            }}
            disabled={index === 0 || pending}
            className={index === 0 ? "invisible" : undefined}
          >
            <ArrowLeft /> Back
          </Button>
          <Button type="submit" variant="brand" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="animate-spin" /> Creating…
              </>
            ) : isLast ? (
              mode === "register" ? (
                "Create account"
              ) : (
                "Create business"
              )
            ) : (
              <>
                Continue <ArrowRight />
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
