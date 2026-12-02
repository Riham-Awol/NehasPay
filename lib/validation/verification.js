import { z } from "zod";
import { getProviderDefinition, normalizeReference } from "@/lib/providers/catalogue";
import { AMOUNT_PATTERN, normalizeAmount, toMinorUnits } from "@/lib/utils/money";

/**
 * Manual verification request. `validateVerificationRequest` applies the
 * selected provider's rules (reference format, currencies, amount limits,
 * receiving-account type). It runs in the browser for instant feedback and
 * again on the server, which is authoritative.
 */

const optionalText = (max, label) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const verificationBaseSchema = z.object({
  providerCode: z
    .string({ required_error: "Select a provider" })
    .min(1, "Select a provider")
    .max(40),
  transactionReference: z
    .string({ required_error: "Enter the transaction ID" })
    .trim()
    .min(1, "Enter the transaction ID")
    .max(64, "Transaction ID is too long"),
  expectedAmount: z
    .string({ required_error: "Enter the expected amount" })
    .trim()
    .min(1, "Enter the expected amount")
    .regex(AMOUNT_PATTERN, "Enter an amount like 1500 or 1500.50"),
  currency: z.string({ required_error: "Select a currency" }).length(3, "Select a currency"),
  receivingAccountId: z
    .string({ required_error: "Select the receiving account" })
    .min(1, "Select the receiving account")
    .max(64),
  externalOrderId: z
    .string({ required_error: "Enter your order ID" })
    .trim()
    .min(1, "Enter your order ID")
    .max(64, "Order ID must be 64 characters or fewer")
    .regex(/^[A-Za-z0-9][A-Za-z0-9_\-./:#]*$/, "Use letters, digits and - _ . / : # only"),
  customerReference: optionalText(120, "Customer reference"),
});

/**
 * @param {object} input raw form values
 * @param {{ providers: Array<object>, receivingAccounts: Array<{ id: string, type: string }> }} ctx
 *   providers: definitions the caller may use (available ones only)
 * @returns {{ success: true, data: object } | { success: false, fieldErrors: Record<string, string[]> }}
 */
export function validateVerificationRequest(input, { providers, receivingAccounts }) {
  const parsed = verificationBaseSchema.safeParse(input ?? {});
  const errors = parsed.success ? {} : { ...parsed.error.flatten().fieldErrors };
  const add = (field, message) => {
    errors[field] = [...(errors[field] ?? []), message];
  };
  const raw = parsed.success ? parsed.data : (input ?? {});

  const definition = getProviderDefinition(raw.providerCode);
  const provider = definition && providers.find((p) => p.code === definition.code);
  if (raw.providerCode && !provider) {
    add(
      "providerCode",
      definition ? `${definition.name} is not available yet` : "Select a supported provider",
    );
  }

  let transactionReference = raw.transactionReference;
  if (provider && typeof transactionReference === "string" && !errors.transactionReference) {
    transactionReference = normalizeReference(provider, transactionReference);
    const rule = provider.transactionId;
    if (rule && !new RegExp(rule.pattern).test(transactionReference)) {
      add(
        "transactionReference",
        `Invalid ${provider.name} transaction ID. ${rule.hint} Example: ${rule.example}`,
      );
    }
  }

  if (provider && raw.currency && !errors.currency && !provider.currencies.includes(raw.currency)) {
    add("currency", `${provider.name} supports ${provider.currencies.join(", ")}`);
  }

  if (provider && raw.expectedAmount && !errors.expectedAmount) {
    const minor = toMinorUnits(raw.expectedAmount);
    if (minor <= 0n) add("expectedAmount", "Amount must be greater than zero");
    else if (provider.amount && minor < toMinorUnits(provider.amount.min))
      add("expectedAmount", `Minimum is ${provider.amount.min}`);
    else if (provider.amount && minor > toMinorUnits(provider.amount.max))
      add("expectedAmount", `Maximum is ${provider.amount.max}`);
  }

  if (raw.receivingAccountId && !errors.receivingAccountId) {
    const account = receivingAccounts.find((a) => a.id === raw.receivingAccountId);
    if (!account) add("receivingAccountId", "Select one of your receiving accounts");
    else if (provider && !provider.receiverTypes.includes(account.type)) {
      add("receivingAccountId", `${provider.name} can't pay into this type of account`);
    }
  }

  if (Object.keys(errors).length > 0) return { success: false, fieldErrors: errors };
  return {
    success: true,
    data: {
      ...parsed.data,
      transactionReference,
      expectedAmount: normalizeAmount(parsed.data.expectedAmount),
    },
  };
}

// ── History filters (URL search params) ────────────────────────────────────

export const TRANSACTION_STATUSES = [
  "VERIFIED",
  "MISMATCH",
  "NOT_FOUND",
  "FAILED",
  "PENDING",
  "PROVIDER_ERROR",
];
export const SORT_OPTIONS = {
  newest: { label: "Newest first" },
  oldest: { label: "Oldest first" },
  amount_desc: { label: "Amount: high to low" },
  amount_asc: { label: "Amount: low to high" },
  status: { label: "Status" },
};
export const PAGE_SIZE = 20;

const dateParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);

export const historyFiltersSchema = z.object({
  q: z
    .string()
    .trim()
    .max(64)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined),
  status: z.enum(TRANSACTION_STATUSES).optional().catch(undefined),
  provider: z
    .string()
    .max(40)
    .optional()
    .catch(undefined)
    .transform((v) => v || undefined),
  environment: z.enum(["SANDBOX", "LIVE"]).optional().catch(undefined),
  review: z.enum(["NONE", "FLAGGED", "REJECTED"]).optional().catch(undefined),
  from: dateParam,
  to: dateParam,
  sort: z.enum(Object.keys(SORT_OPTIONS)).default("newest").catch("newest"),
  page: z.coerce.number().int().min(1).max(100000).default(1).catch(1),
});

export function parseHistoryFilters(searchParams) {
  const plain = Object.fromEntries(
    Object.entries(searchParams ?? {}).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
  );
  return historyFiltersSchema.parse(plain);
}

/** Serialises filters back to a query string (drops defaults/empties). */
export function filtersToQuery(filters, overrides = {}) {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(merged)) {
    if (v === undefined || v === null || v === "") continue;
    if (k === "sort" && v === "newest") continue;
    if (k === "page" && Number(v) === 1) continue;
    params.set(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

// ── Manual review ──────────────────────────────────────────────────────────

/** Deliberately has no "verify" action. */
export const reviewActionSchema = z
  .object({
    action: z.enum(["NOTE", "FLAG", "UNFLAG", "REJECT", "REOPEN"], {
      errorMap: () => ({ message: "Unsupported review action" }),
    }),
    note: z
      .string()
      .trim()
      .max(1000, "Notes must be 1000 characters or fewer")
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((d, ctx) => {
    if ((d.action === "NOTE" || d.action === "REJECT") && !d.note) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["note"],
        message: d.action === "REJECT" ? "Give a reason for rejecting" : "Write a note",
      });
    }
  });
