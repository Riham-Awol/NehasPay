"use server";

import { revalidatePath } from "next/cache";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { runAction } from "@/lib/auth/rbac";
import { formDataToObject } from "@/lib/validation/auth";
import {
  recheckTransaction,
  reviewTransaction,
  submitVerification,
} from "@/services/verification.service";

const P = PERMISSIONS;

/** Called with a plain object from the verification form. */
export async function submitVerificationAction(payload) {
  return runAction(P.VERIFICATIONS_CREATE, async (ctx, meta) => {
    const result = await submitVerification(ctx, payload, meta);
    revalidatePath("/dashboard", "layout");
    return result;
  });
}

export async function recheckTransactionAction(_prev, formData) {
  return runAction(P.VERIFICATIONS_CREATE, async (ctx, meta) => {
    const result = await recheckTransaction(ctx, String(formData.get("transactionId") ?? ""), meta);
    revalidatePath(`/dashboard/verifications/${result.transactionId}`);
    return {
      ...result,
      message: `Re-check complete: ${result.outcome.replace("_", " ").toLowerCase()}.`,
    };
  });
}

export async function reviewTransactionAction(_prev, formData) {
  const input = formDataToObject(formData);
  return runAction(P.VERIFICATIONS_REVIEW, async (ctx, meta) => {
    await reviewTransaction(
      ctx,
      String(input.transactionId ?? ""),
      { action: input.action, note: input.note },
      meta,
    );
    revalidatePath(`/dashboard/verifications/${input.transactionId}`);
    return { message: "Review action recorded." };
  });
}
