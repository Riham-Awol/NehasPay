import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * KPI tile. Pass `value={null}` when the metric isn't available yet; the
 * card then renders a dash and the `unavailableLabel`, never a made-up number.
 * `tag` is an optional small pill above the value (e.g. a share of attempts).
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tag,
  tagTone = "good",
  unavailableLabel = "Not available yet",
  className,
}) {
  const unavailable = value === null || value === undefined;
  return (
    <Card className={cn("min-w-0 gap-0", className)}>
      <CardContent className="p-5">
        {Icon && (
          <span className="text-navy-900 mb-4 flex size-10 items-center justify-center rounded-xl border">
            <Icon className="size-4.5" aria-hidden="true" />
          </span>
        )}
        {tag && !unavailable && (
          <span
            className={cn(
              "mb-1 inline-block rounded-md px-1.5 py-px text-[11px] font-semibold",
              tagTone === "good"
                ? "bg-lime-soft text-navy-900"
                : tagTone === "bad"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-muted text-muted-foreground",
            )}
          >
            {tag}
          </span>
        )}
        <p
          data-slot="stat-value"
          className={cn(
            "text-2xl font-bold tracking-tight whitespace-nowrap tabular-nums",
            unavailable ? "text-muted-foreground/60" : "text-navy-950",
          )}
        >
          {unavailable ? "—" : value}
        </p>
        <p className="text-muted-foreground mt-0.5 text-sm">{label}</p>
        <p className="text-muted-foreground mt-1 text-xs">
          {unavailable ? unavailableLabel : hint}
        </p>
      </CardContent>
    </Card>
  );
}
