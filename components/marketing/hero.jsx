import { ArrowRight, CheckCircle2, Clock, FileSearch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)] opacity-50" />
      <div className="bg-brand/10 pointer-events-none absolute -top-40 left-1/2 size-[42rem] -translate-x-1/2 rounded-full blur-3xl" />

      <div className="container-page relative grid items-center gap-14 py-16 sm:py-24 lg:grid-cols-[1.1fr_1fr] lg:py-28">
        <div>
          <Badge variant="brand" className="mb-6">
            <ShieldCheck /> Launching first in Ethiopia
          </Badge>
          <h1 className="text-navy-950 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Verify every payment <span className="text-brand">before you deliver.</span>
          </h1>
          <p className="text-muted-foreground mt-6 max-w-xl text-lg leading-relaxed">
            PaySure confirms transactions directly with authorized payment providers. Check a
            transaction ID, upload a receipt, or call our API — and stop losing revenue to
            fraudulent or mistaken payment claims.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button variant="brand" size="lg" asChild>
              <Link href="/register">
                Create free account <ArrowRight />
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/#developers">Explore the API</Link>
            </Button>
          </div>
          <ul className="text-muted-foreground mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {[
              "Provider-authorized checks",
              "Multi-tenant & role-based",
              "Audit trail built in",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckCircle2 className="text-success size-4" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <HeroIllustration />
      </div>
    </section>
  );
}

/** Product illustration — static and clearly labelled as an example. */
function HeroIllustration() {
  return (
    <figure
      className="relative mx-auto w-full max-w-md lg:max-w-none"
      aria-label="Product illustration"
    >
      <div className="bg-card shadow-navy-950/10 rounded-2xl border p-2 shadow-2xl">
        <div className="bg-surface rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="text-navy-950 text-sm font-semibold">Verify a payment</p>
            <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-medium">
              Example
            </span>
          </div>
          <div className="mt-4 space-y-3">
            <div className="bg-card rounded-lg border px-3 py-2.5">
              <p className="text-muted-foreground text-[11px]">Transaction ID</p>
              <p className="text-navy-950 font-mono text-sm">TXN-XXXX-XXXX-XXXX</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-card rounded-lg border px-3 py-2.5">
                <p className="text-muted-foreground text-[11px]">Provider</p>
                <p className="text-navy-950 text-sm">Authorized provider</p>
              </div>
              <div className="bg-card rounded-lg border px-3 py-2.5">
                <p className="text-muted-foreground text-[11px]">Expected amount</p>
                <p className="text-navy-950 text-sm">ETB —</p>
              </div>
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            {[
              { icon: FileSearch, label: "Request sent to provider" },
              { icon: Clock, label: "Amount, payee & timestamp matched" },
              { icon: ShieldCheck, label: "Result recorded to audit log" },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-3 text-sm">
                <span className="bg-brand-soft text-brand flex size-7 items-center justify-center rounded-full">
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="text-navy-900">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="text-muted-foreground mt-3 text-center text-xs">
        Illustrative workflow. Live verification launches with provider integrations.
      </figcaption>
    </figure>
  );
}
