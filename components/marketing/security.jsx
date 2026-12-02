import { Database, Fingerprint, KeyRound, Lock } from "lucide-react";
import { SectionHeading } from "./section-heading";

const items = [
  {
    icon: Lock,
    title: "Encrypted everywhere",
    description: "TLS in transit and encryption at rest for receipts and verification records.",
  },
  {
    icon: KeyRound,
    title: "Hashed API keys",
    description: "Keys are shown once and stored only as hashes. Rotate or revoke at any time.",
  },
  {
    icon: Fingerprint,
    title: "Role-based access",
    description: "Granular roles per organization so staff only see what they need.",
  },
  {
    icon: Database,
    title: "Tenant isolation",
    description: "Every record is scoped to its organization, enforced at the data-access layer.",
  },
];

export function Security() {
  return (
    <section id="security" className="bg-surface scroll-mt-20 py-20 sm:py-28">
      <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:items-center">
        <SectionHeading
          align="left"
          eyebrow="Security"
          title="Built like financial infrastructure"
          description="PaySure is designed around least privilege, auditability and strict separation between customers."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, description }) => (
            <div key={title} className="bg-card rounded-xl border p-5">
              <Icon className="text-brand size-5" aria-hidden="true" />
              <h3 className="text-navy-950 mt-3 font-semibold">{title}</h3>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
