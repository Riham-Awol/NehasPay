"use server";

import { revalidatePath } from "next/cache";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { runAction } from "@/lib/auth/rbac";
import { formDataToObject } from "@/lib/validation/auth";
import {
  addReceivingAccount,
  removeReceivingAccount,
  setDefaultReceivingAccount,
  updateBusinessProfile,
  updateBusinessSettings,
} from "@/services/business.service";

const P = PERMISSIONS;

export async function updateBusinessProfileAction(_prev, formData) {
  return runAction(P.BUSINESS_UPDATE, async (ctx, meta) => {
    await updateBusinessProfile(ctx, formDataToObject(formData), meta);
    revalidatePath("/dashboard", "layout");
    return { message: "Business profile saved." };
  });
}

export async function updateBusinessSettingsAction(_prev, formData) {
  return runAction(P.BUSINESS_UPDATE, async (ctx, meta) => {
    await updateBusinessSettings(ctx, formDataToObject(formData), meta);
    revalidatePath("/dashboard", "layout");
    return { message: "Settings saved." };
  });
}

export async function addReceivingAccountAction(_prev, formData) {
  return runAction(P.RECEIVING_ACCOUNTS_MANAGE, async (ctx, meta) => {
    await addReceivingAccount(ctx, formDataToObject(formData), meta);
    revalidatePath("/dashboard/business");
    return { message: "Receiving account added." };
  });
}

export async function removeReceivingAccountAction(_prev, formData) {
  return runAction(P.RECEIVING_ACCOUNTS_MANAGE, async (ctx, meta) => {
    await removeReceivingAccount(ctx, String(formData.get("id") ?? ""), meta);
    revalidatePath("/dashboard/business");
    return { message: "Receiving account removed." };
  });
}

export async function setDefaultReceivingAccountAction(_prev, formData) {
  return runAction(P.RECEIVING_ACCOUNTS_MANAGE, async (ctx, meta) => {
    await setDefaultReceivingAccount(ctx, String(formData.get("id") ?? ""), meta);
    revalidatePath("/dashboard/business");
    return { message: "Default account updated." };
  });
}
