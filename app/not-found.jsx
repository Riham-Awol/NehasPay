import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="bg-surface relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 text-center"
    >
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)] opacity-40" />
      <div className="relative">
        <Logo className="mb-10" />
        <div className="bg-brand-soft text-brand mx-auto mb-5 flex size-14 items-center justify-center rounded-full">
          <Compass className="size-7" aria-hidden="true" />
        </div>
        <p className="text-brand font-mono text-sm font-medium">404</p>
        <h1 className="text-navy-950 mt-2 text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-muted-foreground mx-auto mt-3 max-w-sm">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/">
              <ArrowLeft /> Back to home
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
