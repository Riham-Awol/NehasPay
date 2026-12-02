import { Check } from "lucide-react";
import { SectionHeading } from "./section-heading";

const points = [
  "Scoped, revocable API keys per environment",
  "Idempotent requests and predictable error codes",
  "Signed webhooks for asynchronous results",
  "Sandbox environment for integration testing",
];

const sample = `curl https://api.paysure.example/v1/verifications \\
  -H "Authorization: Bearer $PAYSURE_API_KEY" \\
  -H "Idempotency-Key: order_1042" \\
  -d provider="<provider_code>" \\
  -d transaction_id="<transaction_id>" \\
  -d expected_amount="1500.00" \\
  -d currency="ETB"`;

export function DeveloperSection() {
  return (
    <section id="developers" className="bg-navy-950 scroll-mt-20 py-20 text-white sm:py-28">
      <div className="container-page grid items-center gap-12 lg:grid-cols-2">
        <div>
          <SectionHeading
            align="left"
            eyebrow="For developers"
            title={<span className="text-white">Verification as an API call</span>}
            description={
              <span className="text-sidebar-foreground">
                Build verification into checkout, delivery and reconciliation workflows with a
                clean, versioned REST API.
              </span>
            }
          />
          <ul className="mt-8 space-y-3">
            {points.map((point) => (
              <li key={point} className="text-sidebar-foreground flex items-start gap-3 text-sm">
                <Check className="text-sidebar-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
          <p className="text-sidebar-muted mt-6 text-xs">
            API preview — endpoints and parameters may change before general availability.
          </p>
        </div>
        <div className="border-sidebar-border bg-navy-900 overflow-hidden rounded-xl border shadow-2xl">
          <div className="border-sidebar-border flex items-center gap-2 border-b px-4 py-3">
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="text-sidebar-muted ml-2 font-mono text-xs">
              POST /v1/verifications
            </span>
          </div>
          <pre className="text-sidebar-foreground overflow-x-auto p-5 font-mono text-[13px] leading-relaxed">
            <code>{sample}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
