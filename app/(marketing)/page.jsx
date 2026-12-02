import { CallToAction } from "@/components/marketing/cta";
import { DeveloperSection } from "@/components/marketing/developer-section";
import { Features } from "@/components/marketing/features";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Pricing } from "@/components/marketing/pricing";
import { Security } from "@/components/marketing/security";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <HowItWorks />
      <DeveloperSection />
      <Pricing />
      <Security />
      <CallToAction />
    </>
  );
}
