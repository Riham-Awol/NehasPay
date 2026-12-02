import { BarChart3, Building2, Code2, FileScan, Hash, ScrollText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SectionHeading } from "./section-heading";

const features = [
  {
    icon: Hash,
    title: "Transaction ID verification",
    description:
      "Confirm a payment's status, amount and recipient directly with the issuing provider through authorized integrations.",
  },
  {
    icon: FileScan,
    title: "Receipt upload & OCR",
    description:
      "Upload screenshots or PDF receipts. PaySure extracts the reference, amount and date, then verifies them at the source.",
  },
  {
    icon: Code2,
    title: "Developer API",
    description:
      "REST endpoints, scoped API keys and signed webhooks so you can verify payments inside checkout, POS or ERP flows.",
  },
  {
    icon: Building2,
    title: "Multi-business workspaces",
    description:
      "Separate organizations, branches and teams with role-based access for owners, admins, developers and analysts.",
  },
  {
    icon: BarChart3,
    title: "Usage-based billing",
    description:
      "Pay for the verifications you run. Transparent metering and invoices from your dashboard.",
  },
  {
    icon: ScrollText,
    title: "Complete audit trail",
    description:
      "Every verification, key change and team action is recorded — ready for reconciliation and compliance reviews.",
  },
];

export function Features() {
  return (
    <section id="features" className="bg-surface scroll-mt-20 py-20 sm:py-28">
      <div className="container-page">
        <SectionHeading
          eyebrow="Platform"
          title="Everything you need to trust a payment"
          description="One platform for finance teams, cashiers and developers to confirm that money actually arrived."
        />
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <Card key={title} className="transition-shadow hover:shadow-md">
              <CardHeader>
                <div className="bg-brand-soft text-brand mb-2 flex size-10 items-center justify-center rounded-lg">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <CardTitle>{title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
