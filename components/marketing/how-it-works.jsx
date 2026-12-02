import { SectionHeading } from "./section-heading";

const steps = [
  {
    title: "Connect your business",
    description:
      "Create a workspace, invite your team and choose the payment providers your customers use.",
  },
  {
    title: "Submit a payment to verify",
    description:
      "Enter a transaction ID, upload a receipt, or send a request from your own system via the API.",
  },
  {
    title: "Get a provider-confirmed result",
    description:
      "PaySure checks with the provider and returns a clear verified, mismatched or not-found result — logged for audit.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading eyebrow="How it works" title="From claim to confirmation in three steps" />
        <ol className="mt-14 grid gap-8 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title} className="relative">
              <div className="flex items-center gap-4">
                <span className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold">
                  {index + 1}
                </span>
                {index < steps.length - 1 && (
                  <span className="bg-border hidden h-px flex-1 md:block" aria-hidden="true" />
                )}
              </div>
              <h3 className="text-navy-950 mt-5 text-lg font-semibold">{step.title}</h3>
              <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
