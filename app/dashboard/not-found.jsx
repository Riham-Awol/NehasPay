import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      title="Page not found"
      description="This dashboard page doesn't exist."
      action={
        <Button asChild>
          <Link href="/dashboard">Back to overview</Link>
        </Button>
      }
    />
  );
}
