"use client";

import { useActionState } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { correctReceiptAction } from "@/lib/actions/receipt.actions";
import { cn } from "@/lib/utils";
import { ConfidenceMeter } from "./receipt-badges";

const FIELDS = [
  { key: "providerCode", label: "Provider", type: "provider", required: true },
  { key: "transactionReference", label: "Transaction ID", mono: true, required: true },
  { key: "amount", label: "Amount", inputMode: "decimal", required: true },
  { key: "currency", label: "Currency", placeholder: "ETB", required: true },
  { key: "date", label: "Date", placeholder: "YYYY-MM-DD" },
  { key: "time", label: "Time", placeholder: "HH:MM" },
  { key: "sender", label: "Sender" },
  { key: "receiver", label: "Receiver" },
];

/**
 * Shows each OCR field with its OCR confidence (separate from verification)
 * and lets uploaders correct uncertain values. Every change is logged.
 * @param {{ receiptId: string, fields: Record<string, { value, confidence, source, note? } | null>, uncertain: string[], providers: Array<{ code: string, name: string }>, editable: boolean }} props
 */
export function CorrectionForm({ receiptId, fields, uncertain, providers, editable }) {
  const [state, formAction] = useActionState(correctReceiptAction, null);
  const errors = state?.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="receiptId" value={receiptId} />
      <ActionResult state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => {
          const field = fields[f.key];
          const lowConfidence = uncertain.includes(f.key);
          const flagged = lowConfidence || (f.required && !field?.value);
          const id = `field-${f.key}`;
          const hintId = `${id}-hint`;
          return (
            <div
              key={f.key}
              className={cn(
                "space-y-1.5 rounded-lg p-2",
                flagged && "bg-warning/10 ring-warning/40 ring-1",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={id} className="text-xs">
                  {f.label}{" "}
                  {f.required && <span className="text-muted-foreground">(required)</span>}
                </Label>
                {field?.source === "corrected" ? (
                  <span className="text-brand text-[11px] font-medium">Corrected</span>
                ) : (
                  <ConfidenceMeter value={field?.confidence} />
                )}
              </div>
              {f.type === "provider" ? (
                <Select
                  id={id}
                  name={f.key}
                  defaultValue={field?.value ?? ""}
                  disabled={!editable}
                  className="h-9"
                  aria-invalid={errors[f.key] ? true : undefined}
                  aria-describedby={flagged ? hintId : undefined}
                >
                  <option value="">Not detected</option>
                  {providers.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id={id}
                  name={f.key}
                  defaultValue={field?.value ?? ""}
                  placeholder={f.placeholder ?? (field ? "" : "Not detected")}
                  inputMode={f.inputMode}
                  disabled={!editable}
                  aria-invalid={errors[f.key] ? true : undefined}
                  aria-describedby={flagged ? hintId : undefined}
                  className={cn("h-9", f.mono && "font-mono")}
                />
              )}
              {errors[f.key] && <p className="text-destructive text-xs">{errors[f.key][0]}</p>}
              {!errors[f.key] && flagged && (
                <p id={hintId} className="text-warning-foreground text-xs">
                  {field?.note ??
                    (!field?.value
                      ? "Not found on the receipt — enter it if you can see it."
                      : "Low OCR confidence — please check against the image.")}
                </p>
              )}
              {!errors[f.key] && !flagged && field?.note && (
                <p className="text-warning-foreground text-xs">{field.note}</p>
              )}
            </div>
          );
        })}
      </div>
      {editable && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs">
            Saving confirms the values shown, including highlighted ones. Every change is logged.
          </p>
          <SubmitButton variant="outline" pendingLabel="Saving…">
            Confirm &amp; save
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
