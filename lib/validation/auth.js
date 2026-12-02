import { z } from "zod";

/**
 * Auth form schemas — shared by client forms and server actions so the
 * same rules apply on both sides.
 */

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .max(254)
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/\d/, "Include a number");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(100),
    organizationName: z.string().trim().min(2, "Enter your business name").max(120),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the terms to continue" }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

/** Converts FormData into a plain object suitable for Zod parsing. */
export function formDataToObject(formData) {
  const obj = Object.fromEntries(formData.entries());
  if ("acceptTerms" in obj)
    obj.acceptTerms = obj.acceptTerms === "on" || obj.acceptTerms === "true";
  return obj;
}
