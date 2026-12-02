"use server";

import { formDataToObject, loginSchema, registerSchema } from "@/lib/validation/auth";

/**
 * Server actions for the auth forms. Input is validated server-side today;
 * account creation and sign-in are wired to Auth.js in Phase 2. Until then
 * these actions return an explicit "not enabled" result — they never
 * pretend to create a session.
 *
 * @returns {Promise<import("@/types").ActionResult>}
 */

const NOT_ENABLED =
  "Account access is not enabled yet. Authentication goes live in the next release.";

export async function loginAction(_prevState, formData) {
  const input = formDataToObject(formData);
  const values = { email: input.email ?? "" }; // echoed back so fields survive form reset
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, values, fieldErrors: parsed.error.flatten().fieldErrors };
  }
  // Phase 2: hand off to Auth.js (signIn / user + organization creation).
  return { ok: false, values, message: NOT_ENABLED };
}

export async function registerAction(_prevState, formData) {
  const input = formDataToObject(formData);
  // Passwords are never echoed back.
  const values = {
    name: input.name ?? "",
    organizationName: input.organizationName ?? "",
    email: input.email ?? "",
  };
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, values, fieldErrors: parsed.error.flatten().fieldErrors };
  }
  // Phase 2: hand off to Auth.js (signIn / user + organization creation).
  return { ok: false, values, message: NOT_ENABLED };
}
