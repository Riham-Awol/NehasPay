import { Check } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { SectionHeading } from "./section-heading";

// Prices are intentionally not published until billing launches.
const plans = [
  {
    name: "Starter",
    summary: "For small shops verifying payments manually.",
    price: "Free trial",
    features: [
      "Dashboard verification",
      "Receipt uploads",
      "Up to 3 team members",
      "Email support",
    ],
    cta: { label: "Start free", href: "/register" },
  },
  {
    name: "Growth",
    summary: "For growing businesses automating verification.",
    price: "Usage-based",
    featured: true,
    features: [
      "Everything in Starter",
      "Developer API & webhooks",
      "Unlimited team members",
      "Usage analytics",
    ],
    cta: { label: "Get started", href: "/register" },
  },
  {
    name: "Enterprise",
    summary: "For banks, marketplaces and high-volume merchants.",
    price: "Custom",
    features: [
      "Volume pricing",
      "Dedicated support",
      "Custom integrations",
      "SLA & compliance review",
    ],
    cta: { label: "Contact sales", href: "mailto:sales@paysure.example" },
  },
];

export function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-20 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          eyebrow="Pricing"
          title="Simple plans that scale with you"
          description="Final pricing will be announced at launch. Start with a free trial — no card required."
        />
        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.name}
              className={cn(
                "flex flex-col",
                plan.featured && "border-brand ring-brand relative shadow-lg ring-1",
              )}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                  {plan.featured && <Badge variant="brand">Most popular</Badge>}
                </div>
                <CardDescription>{plan.summary}</CardDescription>
                <p className="text-navy-950 pt-4 text-3xl font-semibold tracking-tight">
                  {plan.price}
                </p>
              </CardHeader>
              <CardContent className="flex-1">
                <ul className="space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3 text-sm">
                      <Check className="text-brand mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                <Button className="w-full" variant={plan.featured ? "brand" : "outline"} asChild>
                  <Link href={plan.cta.href}>{plan.cta.label}</Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
