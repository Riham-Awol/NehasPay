"use client";

import { Flag, FlagOff, RefreshCw, RotateCcw, StickyNote, XCircle } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { ActionResult } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Label } from "@/components/ui/label";
import {
  recheckTransactionAction,
  reviewTransactionAction,
} from "@/lib/actions/verification.actions";

function ReviewForm({
  transactionId,
  action,
  label,
  icon,
  variant = "outline",
  needsNote,
  notePlaceholder,
}) {
  const [state, formAction] = useActionState(reviewTransactionAction, null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setOpen(false);
    }
  }, [state]);

  if (needsNote && !open) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-background hover:bg-muted inline-flex h-8 w-full items-center justify-center gap-2 rounded-md border px-3 text-xs font-medium shadow-xs [&_svg]:size-4"
        >
          {icon}
          {label}
        </button>
        {state?.ok && <ActionResult state={state} />}
      </div>
    );
  }

  return (
    <form ref={ref} action={formAction} className="space-y-2">
      <input type="hidden" name="transactionId" value={transactionId} />
      <input type="hidden" name="action" value={action} />
      {needsNote && (
        <div className="space-y-1.5">
          <Label htmlFor={`note-${action}`} className="text-xs">
            {action === "REJECT" ? "Reason for rejecting" : "Note"}
          </Label>
          <textarea
            id={`note-${action}`}
            name="note"
            rows={3}
            maxLength={1000}
            required
            placeholder={notePlaceholder}
            className="border-input bg-background focus-visible:border-ring focus-visible:outline-ring/40 w-full rounded-md border px-3 py-2 text-sm shadow-xs focus-visible:outline-2"
          />
        </div>
      )}
      <ActionResult state={state} />
      <SubmitButton variant={variant} size="sm" className="w-full" pendingLabel="Saving…">
        {icon}
        {label}
      </SubmitButton>
    </form>
  );
}

function RecheckForm({ transactionId }) {
  const [state, formAction] = useActionState(recheckTransactionAction, null);
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="transactionId" value={transactionId} />
      <ActionResult state={state} />
      <SubmitButton
        variant="brand"
        size="sm"
        className="w-full"
        pendingLabel="Checking with provider…"
      >
        <RefreshCw /> Re-check with provider
      </SubmitButton>
    </form>
  );
}

/**
 * Manual review controls. Note the absence of any "mark as verified" control:
 * verification status comes only from the provider.
 */
export function ReviewPanel({ transactionId, reviewState, status, canReview, canRecheck }) {
  return (
    <div className="space-y-3">
      {canRecheck && status !== "VERIFIED" && <RecheckForm transactionId={transactionId} />}
      {canReview && (
        <>
          <ReviewForm
            transactionId={transactionId}
            action="NOTE"
            label="Add note"
            icon={<StickyNote />}
            needsNote
            notePlaceholder="What did you check or learn?"
          />
          {reviewState === "NONE" && (
            <ReviewForm
              transactionId={transactionId}
              action="FLAG"
              label="Flag for follow-up"
              icon={<Flag />}
            />
          )}
          {reviewState === "FLAGGED" && (
            <ReviewForm
              transactionId={transactionId}
              action="UNFLAG"
              label="Remove flag"
              icon={<FlagOff />}
            />
          )}
          {reviewState !== "REJECTED" && (
            <ReviewForm
              transactionId={transactionId}
              action="REJECT"
              label="Reject payment"
              icon={<XCircle />}
              needsNote
              notePlaceholder="Why is this payment not accepted?"
            />
          )}
          {reviewState === "REJECTED" && (
            <ReviewForm
              transactionId={transactionId}
              action="REOPEN"
              label="Reopen"
              icon={<RotateCcw />}
            />
          )}
        </>
      )}
      <p className="text-muted-foreground text-xs">
        Reviewers can annotate, flag or reject payments. Only the provider can mark a payment as
        verified.
      </p>
    </div>
  );
}
