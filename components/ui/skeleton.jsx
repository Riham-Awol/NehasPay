import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn("bg-muted animate-pulse rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
