import { z } from "zod";

/**
 * Auth schemas — shared by client forms and server actions/services so the
 * same rules apply on both sides. The server is authoritative.
 */

export const emailSchema = z
  .string({ required_error: "Email is required" })
  .trim()
  .min(1, "Email is required")
  .max(254)
  .email("Enter a valid email address")
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string({ required_error: "Password is required" })
  .min(10, "Use at least 10 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/\d/, "Include a number");

export const nameSchema = z
  .string({ required_error: "Enter your full name" })
  .trim()
  .min(2, "Enter your full name")
  .max(100);

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required")
    .max(128),
});

const withConfirm = (shape) =>
  z
    .object({ ...shape, confirmPassword: z.string({ required_error: "Confirm your password" }) })
    .refine((d) => d.password === d.confirmPassword, {
      path: ["confirmPassword"],
      message: "Passwords do not match",
    });

/** Onboarding step 1: personal account. */
export const accountSchema = withConfirm({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the terms to continue" }),
  }),
});

export const invitedAccountSchema = withConfirm({
  name: nameSchema,
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the terms to continue" }),
  }),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = withConfirm({
  token: z.string().min(20, "This reset link is invalid").max(200),
  password: passwordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((d) => d.password !== d.currentPassword, {
    path: ["password"],
    message: "Choose a password different from your current one",
  });

export const profileSchema = z.object({ name: nameSchema });

/** Converts FormData into a plain object suitable for Zod parsing. */
export function formDataToObject(formData) {
  const obj = Object.fromEntries(formData.entries());
  for (const key of Object.keys(obj)) {
    if (key.startsWith("$ACTION")) delete obj[key];
  }
  if ("acceptTerms" in obj)
    obj.acceptTerms = obj.acceptTerms === "on" || obj.acceptTerms === "true";
  return obj;
}

/** Only allow same-origin relative redirects (prevents open redirects). */
export function safeRedirectPath(value, fallback = "/dashboard") {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
