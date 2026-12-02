/** Presentation metadata for verification outcomes (shared by UI and exports). */
export const OUTCOME_META = {
  VERIFIED: {
    label: "Verified",
    variant: "success",
    tone: "success",
    headline: "Payment verified",
    group: "successful",
  },
  MISMATCH: {
    label: "Mismatch",
    variant: "destructive",
    tone: "destructive",
    headline: "Payment details don't match",
    group: "failed",
  },
  NOT_FOUND: {
    label: "Not found",
    variant: "destructive",
    tone: "destructive",
    headline: "Transaction not found",
    group: "failed",
  },
  FAILED: {
    label: "Failed",
    variant: "destructive",
    tone: "destructive",
    headline: "Payment failed or reversed",
    group: "failed",
  },
  PENDING: {
    label: "Pending",
    variant: "warning",
    tone: "warning",
    headline: "Not confirmed yet",
    group: "pending",
  },
  PROVIDER_ERROR: {
    label: "Provider error",
    variant: "warning",
    tone: "warning",
    headline: "Provider unavailable",
    group: "pending",
  },
  DUPLICATE: {
    label: "Duplicate",
    variant: "secondary",
    tone: "muted",
    headline: "Duplicate — not processed",
    group: "duplicate",
  },
};

export const REVIEW_META = {
  NONE: null,
  FLAGGED: { label: "Flagged", variant: "warning" },
  REJECTED: { label: "Rejected", variant: "destructive" },
};

export const REVIEW_ACTION_LABELS = {
  NOTE: "Added a note",
  FLAG: "Flagged for follow-up",
  UNFLAG: "Removed flag",
  REJECT: "Rejected",
  REOPEN: "Reopened",
  RECHECK: "Re-checked with provider",
};

export const SOURCE_LABELS = {
  MANUAL: "Manual",
  RECHECK: "Re-check",
  API: "API",
  RECEIPT: "Receipt",
};
