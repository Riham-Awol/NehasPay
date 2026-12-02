import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * KPI tile. Pass `value={null}` when the metric isn't available yet; the
 * card then renders a dash and the `unavailableLabel`, never a made-up number.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  unavailableLabel = "Not available yet",
  className,
}) {
  const unavailable = value === null || value === undefined;
  return (
    <Card className={cn("gap-0", className)}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-muted-foreground text-sm font-medium">{label}</p>
          {Icon && (
            <span className="bg-brand-soft text-brand flex size-8 items-center justify-center rounded-md">
              <Icon className="size-4" aria-hidden="true" />
            </span>
          )}
        </div>
        <p
          className={cn(
            "mt-3 text-3xl font-semibold tracking-tight tabular-nums",
            unavailable ? "text-muted-foreground/60" : "text-navy-950",
          )}
        >
          {unavailable ? "—" : value}
        </p>
        <p className="text-muted-foreground mt-1 text-xs">
          {unavailable ? unavailableLabel : hint}
        </p>
      </CardContent>
    </Card>
  );
}
