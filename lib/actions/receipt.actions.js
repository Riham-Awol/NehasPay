"use server";

import { revalidatePath } from "next/cache";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { runAction } from "@/lib/auth/rbac";
import { formDataToObject } from "@/lib/validation/auth";
import {
  correctReceiptFields,
  dismissReceipt,
  reprocessReceipt,
  submitReceipt,
} from "@/services/receipt.service";

const P = PERMISSIONS;
const pick = (obj, keys) =>
  Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

export async function correctReceiptAction(_prev, formData) {
  const input = formDataToObject(formData);
  return runAction(P.RECEIPTS_UPLOAD, async (ctx, meta) => {
    const fields = pick(input, [
      "providerCode",
      "transactionReference",
      "amount",
      "currency",
      "date",
      "time",
      "sender",
      "receiver",
    ]);
    const result = await correctReceiptFields(ctx, String(input.receiptId ?? ""), fields, meta);
    revalidatePath(`/dashboard/receipts/${input.receiptId}`);
    return {
      message: result.changes
        ? `Saved ${result.changes} correction${result.changes === 1 ? "" : "s"}.`
        : "No changes to save.",
    };
  });
}

export async function submitReceiptAction(_prev, formData) {
  const input = formDataToObject(formData);
  return runAction(P.RECEIPTS_UPLOAD, async (ctx, meta) => {
    const result = await submitReceipt(
      ctx,
      String(input.receiptId ?? ""),
      pick(input, ["expectedAmount", "receivingAccountId", "externalOrderId", "customerReference"]),
      meta,
    );
    revalidatePath(`/dashboard/receipts/${input.receiptId}`);
    return { ...result, message: "Submitted to the provider." };
  });
}

export async function dismissReceiptAction(_prev, formData) {
  const input = formDataToObject(formData);
  return runAction(P.VERIFICATIONS_REVIEW, async (ctx, meta) => {
    await dismissReceipt(ctx, String(input.receiptId ?? ""), input.reason ?? "", meta);
    revalidatePath(`/dashboard/receipts/${input.receiptId}`);
    return { message: "Receipt dismissed." };
  });
}

export async function reprocessReceiptAction(_prev, formData) {
  const id = String(formData.get("receiptId") ?? "");
  return runAction(P.RECEIPTS_UPLOAD, async (ctx, meta) => {
    const result = await reprocessReceipt(ctx, id, meta);
    revalidatePath(`/dashboard/receipts/${id}`);
    return { message: `Re-processed: ${result.status.replace("_", " ").toLowerCase()}.` };
  });
}
