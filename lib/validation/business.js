import { z } from "zod";
import { COUNTRIES, CURRENCIES, TIMEZONES } from "@/lib/config/reference-data";

const BUSINESS_TYPE_VALUES = [
  "SOLE_PROPRIETORSHIP",
  "PRIVATE_LIMITED_COMPANY",
  "SHARE_COMPANY",
  "PARTNERSHIP",
  "COOPERATIVE",
  "NON_PROFIT",
  "GOVERNMENT",
  "OTHER",
];
const INDUSTRY_VALUES = [
  "RETAIL",
  "ECOMMERCE",
  "HOSPITALITY",
  "PROFESSIONAL_SERVICES",
  "EDUCATION",
  "HEALTHCARE",
  "LOGISTICS",
  "FINANCIAL_SERVICES",
  "TECHNOLOGY",
  "OTHER",
];

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const phoneSchema = z
  .string({ required_error: "Enter a phone number" })
  .trim()
  .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number, e.g. +251 911 234 567");

// ── Onboarding steps 2–8 ────────────────────────────────────────────────────

export const businessNameStep = z.object({
  businessName: z
    .string({ required_error: "Enter your business name" })
    .trim()
    .min(2, "Enter your business name")
    .max(120),
  legalName: optionalText(160),
});

export const businessTypeStep = z.object({
  businessType: z.enum(BUSINESS_TYPE_VALUES, {
    errorMap: () => ({ message: "Select a business type" }),
  }),
  industry: z.enum(INDUSTRY_VALUES, { errorMap: () => ({ message: "Select an industry" }) }),
});

export const countryStep = z.object({
  country: z
    .string({ required_error: "Select a country" })
    .refine((v) => COUNTRIES.some((c) => c.code === v), "Select a supported country"),
});

export const currencyStep = z.object({
  currency: z
    .string({ required_error: "Select a currency" })
    .refine((v) => CURRENCIES.some((c) => c.code === v), "Select a supported currency"),
});

export const contactStep = z.object({
  businessEmail: z
    .string()
    .trim()
    .min(1, "Enter a business email")
    .email("Enter a valid email address")
    .max(254)
    .transform((v) => v.toLowerCase()),
  phone: phoneSchema,
  website: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine(
      (v) => !v || /^https?:\/\/[^\s]+\.[^\s]+$/.test(v),
      "Enter a full URL starting with https://",
    ),
  addressLine: optionalText(200),
  city: optionalText(100),
  taxId: optionalText(40),
});

export const receivingAccountSchema = z.object({
  type: z.enum(["BANK_ACCOUNT", "MOBILE_WALLET", "OTHER"], {
    errorMap: () => ({ message: "Select an account type" }),
  }),
  providerName: z.string().trim().min(2, "Enter the bank or wallet provider").max(100),
  accountName: z.string().trim().min(2, "Enter the account holder name").max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z +-]{4,34}$/, "Enter a valid account or wallet number"),
});

export const receivingStep = z.discriminatedUnion("addReceivingAccount", [
  z.object({ addReceivingAccount: z.literal(false) }),
  z.object({ addReceivingAccount: z.literal(true), receivingAccount: receivingAccountSchema }),
]);

export const planStep = z.object({
  plan: z.enum(["STARTER", "GROWTH", "ENTERPRISE"], {
    errorMap: () => ({ message: "Select a plan" }),
  }),
});

/** Ordered business steps (2–8) — shared by registration and "new business". */
export const BUSINESS_STEPS = [
  { id: "business-name", title: "Business name", schema: businessNameStep },
  { id: "business-type", title: "Business type", schema: businessTypeStep },
  { id: "country", title: "Country", schema: countryStep },
  { id: "currency", title: "Currency", schema: currencyStep },
  { id: "contact", title: "Contact details", schema: contactStep },
  { id: "receiving", title: "Receiving account", schema: receivingStep },
  { id: "plan", title: "Plan", schema: planStep },
];

/** Full business onboarding payload, validated again on the server. */
export const businessOnboardingSchema = businessNameStep
  .merge(businessTypeStep)
  .merge(countryStep)
  .merge(currencyStep)
  .merge(contactStep)
  .merge(planStep)
  .and(receivingStep);

export const businessProfileSchema = businessNameStep.merge(businessTypeStep).merge(contactStep);

export const businessSettingsSchema = z.object({
  country: countryStep.shape.country,
  currency: currencyStep.shape.currency,
  timezone: z.string().refine((v) => TIMEZONES.includes(v), "Select a supported timezone"),
});
