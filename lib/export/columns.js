import { getProviderDefinition } from "@/lib/providers/catalogue";

const yesNo = (v) => (v === true ? "Yes" : v === false ? "No" : "Unavailable");
const iso = (d) => (d ? new Date(d).toISOString() : "");
const dec = (d) =>
  d == null ? "" : typeof d === "object" && "toFixed" in d ? d.toFixed(2) : String(d);

/** Column definitions shared by CSV and PDF exports. */
export const EXPORT_COLUMNS = [
  { key: "createdAt", label: "Submitted at (UTC)", value: (r) => iso(r.createdAt) },
  {
    key: "transactionReference",
    label: "Transaction reference",
    value: (r) => r.transactionReference,
  },
  {
    key: "provider",
    label: "Provider",
    value: (r) => getProviderDefinition(r.providerCode)?.name ?? r.providerCode,
  },
  { key: "environment", label: "Environment", value: (r) => r.environment },
  { key: "status", label: "Status", value: (r) => r.status },
  { key: "reviewState", label: "Review", value: (r) => r.reviewState },
  { key: "expectedAmount", label: "Expected amount", value: (r) => dec(r.expectedAmount) },
  { key: "actualAmount", label: "Confirmed amount", value: (r) => dec(r.actualAmount) },
  { key: "currency", label: "Currency", value: (r) => r.currency },
  { key: "paidAt", label: "Payment date (UTC)", value: (r) => iso(r.paidAt) },
  {
    key: "expectedReceiverAccount",
    label: "Expected receiver",
    value: (r) => r.expectedReceiverAccount ?? "",
  },
  { key: "receiverMatch", label: "Receiver match", value: (r) => yesNo(r.receiverMatch) },
  { key: "amountMatch", label: "Amount match", value: (r) => yesNo(r.amountMatch) },
  { key: "externalOrderId", label: "External order ID", value: (r) => r.externalOrderId ?? "" },
  {
    key: "customerReference",
    label: "Customer reference",
    value: (r) => r.customerReference ?? "",
  },
  { key: "attemptCount", label: "Attempts", value: (r) => String(r.attemptCount) },
  {
    key: "duplicateAttemptCount",
    label: "Duplicate attempts",
    value: (r) => String(r.duplicateAttemptCount),
  },
  { key: "verifiedAt", label: "Verified at (UTC)", value: (r) => iso(r.verifiedAt) },
  {
    key: "providerEvidenceRef",
    label: "Provider evidence ref",
    value: (r) => r.providerEvidenceRef ?? "",
  },
];
