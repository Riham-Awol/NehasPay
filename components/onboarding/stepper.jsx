import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Vertical step list (desktop) + compact progress bar (mobile). */
export function Stepper({ steps, current }) {
  const pct = Math.round(((current + 1) / steps.length) * 100);
  return (
    <>
      <div className="lg:hidden" aria-hidden="true">
        <div className="text-muted-foreground flex items-center justify-between text-xs font-medium">
          <span>
            Step {current + 1} of {steps.length}
          </span>
          <span>{steps[current].title}</span>
        </div>
        <div className="bg-muted mt-2 h-1.5 overflow-hidden rounded-full">
          <div
            className="bg-brand h-full rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <ol className="hidden space-y-1 lg:block" aria-label="Onboarding progress">
        {steps.map((step, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li
              key={step.id}
              aria-current={active ? "step" : undefined}
              className="flex items-center gap-3 py-1.5"
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                  done && "border-brand bg-brand text-brand-foreground",
                  active && "border-brand text-brand",
                  !done && !active && "text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span
                className={cn(
                  "text-sm",
                  active ? "text-navy-950 font-semibold" : "text-muted-foreground",
                )}
              >
                {step.title}
                {done && <span className="sr-only"> (completed)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
