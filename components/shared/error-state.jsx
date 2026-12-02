"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Error state used by route-level error boundaries. Shows the error digest
 * (a server-generated reference) but never the raw message or stack.
 */
export function ErrorState({
  title = "Something went wrong",
  description = "An unexpected error occurred. Please try again. If the problem persists, contact support.",
  digest,
  onRetry,
  className,
  children,
}) {
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-center justify-center px-6 py-16 text-center", className)}
    >
      <div className="bg-destructive/10 text-destructive mb-4 flex size-12 items-center justify-center rounded-full">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-muted-foreground mt-1.5 max-w-md text-sm">{description}</p>
      {digest && (
        <p className="text-muted-foreground mt-3 font-mono text-xs">Reference: {digest}</p>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <Button onClick={onRetry}>
            <RotateCw /> Try again
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}
