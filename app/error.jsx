"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function Error({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center">
      <ErrorState digest={error?.digest} onRetry={reset}>
        <Button variant="outline" asChild>
          <Link href="/">Back to home</Link>
        </Button>
      </ErrorState>
    </main>
  );
}
