"use server";

import { redirect } from "next/navigation";
import { toActionError } from "@/lib/auth/rbac";
import {
  clearSessionCookie,
  getCurrentSession,
  getRequestMetadata,
  getSessionCookie,
  setSessionCookie,
} from "@/lib/auth/session";
import { formDataToObject, safeRedirectPath } from "@/lib/validation/auth";
import {
  login,
  registerAccountWithBusiness,
  requestPasswordReset,
  resendVerificationEmail,
  resetPassword,
} from "@/services/auth.service";
import { recordAudit } from "@/services/audit.service";
import { deleteSessionByToken } from "@/services/session.service";
import { acceptInvitation, registerFromInvitation } from "@/services/team.service";

/**
 * Public auth actions. Each returns `{ ok, message?, fieldErrors?, code? }`
 * or redirects on success. Passwords are never echoed back to the client.
 */

export async function loginAction(_prev, formData) {
  const input = formDataToObject(formData);
  const values = { email: typeof input.email === "string" ? input.email : "" };
  let session;
  try {
    const result = await login(input, await getRequestMetadata());
    await setSessionCookie(result.token, result.session.expiresAt);
    session = result.session;
  } catch (error) {
    return { ...toActionError(error), values };
  }
  redirect(safeRedirectPath(input.next, session.activeBusinessId ? "/dashboard" : "/onboarding"));
}

/** Called with a JSON payload from the multi-step onboarding wizard. */
export async function registerAction(payload) {
  try {
    const { email } = await registerAccountWithBusiness(payload, await getRequestMetadata());
    return { ok: true, email };
  } catch (error) {
    return toActionError(error);
  }
}

export async function logoutAction() {
  const token = await getSessionCookie();
  const current = await getCurrentSession();
  if (token) await deleteSessionByToken(token);
  await clearSessionCookie();
  if (current) {
    await recordAudit({
      actorUserId: current.user.id,
      action: "auth.logout",
      entityType: "Session",
      entityId: current.session.id,
      meta: await getRequestMetadata(),
    });
  }
  redirect("/login?signedOut=1");
}

const GENERIC_RESET =
  "If an account exists for that email, we've sent a link to reset your password. Check your inbox.";

export async function forgotPasswordAction(_prev, formData) {
  const input = formDataToObject(formData);
  try {
    await requestPasswordReset(input, await getRequestMetadata());
    return { ok: true, message: GENERIC_RESET };
  } catch (error) {
    return { ...toActionError(error), values: { email: input.email ?? "" } };
  }
}

export async function resendVerificationAction(_prev, formData) {
  const input = formDataToObject(formData);
  try {
    await resendVerificationEmail(input, await getRequestMetadata());
    return {
      ok: true,
      message: "If that account still needs verification, we've sent a new link.",
    };
  } catch (error) {
    return toActionError(error);
  }
}

export async function resetPasswordAction(_prev, formData) {
  try {
    await resetPassword(formDataToObject(formData), await getRequestMetadata());
  } catch (error) {
    return toActionError(error);
  }
  redirect("/login?reset=1");
}

export async function acceptInvitationAction(_prev, formData) {
  const current = await getCurrentSession();
  if (!current) return { ok: false, message: "Please sign in to accept this invitation." };
  try {
    await acceptInvitation(
      current,
      String(formData.get("token") ?? ""),
      await getRequestMetadata(),
    );
  } catch (error) {
    return toActionError(error);
  }
  redirect("/dashboard?joined=1");
}

export async function registerInvitedAction(_prev, formData) {
  const input = formDataToObject(formData);
  try {
    const { token, session } = await registerFromInvitation(
      String(input.token ?? ""),
      input,
      await getRequestMetadata(),
    );
    await setSessionCookie(token, session.expiresAt);
  } catch (error) {
    return { ...toActionError(error), values: { name: input.name ?? "" } };
  }
  redirect("/dashboard?joined=1");
}
