import { Info } from "lucide-react";
import Link from "next/link";

export function PreviewBanner() {
  return (
    <div className="border-brand/15 bg-brand-soft/60 text-navy-900 border-b px-4 py-2.5 text-sm sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl items-start gap-2.5">
        <Info className="text-brand mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <span className="font-medium">Preview mode.</span> Authentication and workspace data are
          enabled in the next phase. No verification data is shown until provider integrations go
          live.{" "}
          <Link
            href="/register"
            className="text-brand font-medium underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
