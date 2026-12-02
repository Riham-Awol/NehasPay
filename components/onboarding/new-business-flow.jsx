"use client";

import { useRouter } from "next/navigation";
import { createBusinessAction } from "@/lib/actions/account.actions";
import { OnboardingWizard } from "./onboarding-wizard";

export function NewBusinessFlow() {
  const router = useRouter();
  return (
    <OnboardingWizard
      mode="business"
      action={createBusinessAction}
      onSuccess={() => {
        router.push("/dashboard?created=1");
        router.refresh();
      }}
    />
  );
}
