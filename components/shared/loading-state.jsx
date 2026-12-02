import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function Spinner({ className, label = "Loading" }) {
  return (
    <span role="status" className="inline-flex items-center">
      <Loader2 className={cn("text-brand size-5 animate-spin", className)} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function LoadingState({ label = "Loading…", className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 py-16", className)}>
      <Spinner className="size-7" label={label} />
      <p className="text-muted-foreground text-sm" aria-hidden="true">
        {label}
      </p>
    </div>
  );
}
