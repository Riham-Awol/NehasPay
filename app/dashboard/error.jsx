"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function DashboardError({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="bg-card rounded-xl border">
      <ErrorState title="We couldn't load this page" digest={error?.digest} onRetry={reset}>
        <Button variant="outline" asChild>
          <Link href="/dashboard">Back to overview</Link>
        </Button>
      </ErrorState>
    </div>
  );
}
