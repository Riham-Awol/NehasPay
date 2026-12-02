"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/lib/auth/rbac";
import { clearSessionCookie } from "@/lib/auth/session";
import { formDataToObject } from "@/lib/validation/auth";
import { changePassword, updateProfile } from "@/services/auth.service";
import { createBusinessForUser } from "@/services/business.service";
import { recordAudit } from "@/services/audit.service";
import { revokeOtherSessions, revokeSession } from "@/services/session.service";
import { switchActiveBusiness } from "@/services/tenant.service";
import { leaveBusiness } from "@/services/team.service";

/** Personal account actions: any signed-in user, no business permission needed. */

const ANY_USER = { requireBusiness: false };

export async function updateProfileAction(_prev, formData) {
  return runAction(
    null,
    async (ctx) => {
      await updateProfile(ctx.user, formDataToObject(formData));
      revalidatePath("/dashboard", "layout");
      return { message: "Profile updated." };
    },
    ANY_USER,
  );
}

export async function changePasswordAction(_prev, formData) {
  return runAction(
    null,
    async (ctx, meta) => {
      await changePassword(ctx.user, ctx.session.id, formDataToObject(formData), meta);
      revalidatePath("/dashboard/account");
      return { message: "Password changed. Other sessions were signed out." };
    },
    ANY_USER,
  );
}

export async function revokeSessionAction(_prev, formData) {
  return runAction(
    null,
    async (ctx, meta) => {
      const sessionId = String(formData.get("sessionId") ?? "");
      await revokeSession(ctx.user.id, sessionId);
      await recordAudit({
        actorUserId: ctx.user.id,
        action: "auth.session_revoked",
        entityType: "Session",
        entityId: sessionId,
        meta,
      });
      if (sessionId === ctx.session.id) {
        await clearSessionCookie();
        redirect("/login");
      }
      revalidatePath("/dashboard/account");
      return { message: "Session signed out." };
    },
    ANY_USER,
  );
}

export async function revokeOtherSessionsAction() {
  return runAction(
    null,
    async (ctx, meta) => {
      const count = await revokeOtherSessions(ctx.user.id, ctx.session.id);
      await recordAudit({
        actorUserId: ctx.user.id,
        action: "auth.sessions_revoked",
        metadata: { count },
        meta,
      });
      revalidatePath("/dashboard/account");
      return { message: `Signed out of ${count} other session${count === 1 ? "" : "s"}.` };
    },
    ANY_USER,
  );
}

export async function switchBusinessAction(formData) {
  const result = await runAction(
    null,
    async (ctx, meta) => switchActiveBusiness(ctx, String(formData.get("businessId") ?? ""), meta),
    ANY_USER,
  );
  if (result.ok) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }
  return result;
}

/** Signed-in user creates another business (onboarding steps 2–8). */
export async function createBusinessAction(payload) {
  const result = await runAction(
    null,
    async (ctx, meta) => {
      const business = await createBusinessForUser(ctx.user, payload, meta);
      await switchActiveBusiness(ctx, business.id, meta);
      return { businessId: business.id };
    },
    ANY_USER,
  );
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function leaveBusinessAction() {
  const result = await runAction(null, (ctx, meta) => leaveBusiness(ctx, meta));
  if (result.ok) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }
  return result;
}
