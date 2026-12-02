import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CallToAction() {
  return (
    <section className="py-20 sm:py-24">
      <div className="container-page">
        <div className="bg-primary relative overflow-hidden rounded-2xl px-6 py-14 text-center sm:px-12">
          <div className="bg-brand/40 pointer-events-none absolute -right-20 -bottom-24 size-80 rounded-full blur-3xl" />
          <h2 className="relative text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Stop guessing. Start verifying.
          </h2>
          <p className="text-sidebar-foreground relative mx-auto mt-4 max-w-xl">
            Set up your PaySure workspace in minutes and give your team confidence in every payment.
          </p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button variant="brand" size="lg" asChild>
              <Link href="/register">
                Create your account <ArrowRight />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
              asChild
            >
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
