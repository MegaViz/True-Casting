/**
 * Home `/` composition (Server Component). The (landing) layout already wraps
 * this in LandingShell; wrapping it again nests a second fixed scroller and
 * clips the page. Each section animates its own parts on scroll (landing.css).
 */
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { HeroSection } from "@/app/(landing)/components/home/hero-section";
import {
  AudienceSplitSection,
  ClosingSplitCta,
  PricingSummarySection,
  TalentShowcaseSection,
  WhatIsTrueCastingSection,
} from "@/app/(landing)/components/home/home-sections";
import { HowItWorksSection } from "@/app/(landing)/components/home/how-it-works-section";
import { SafetySection } from "@/app/(landing)/components/home/safety-section";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { homeFaqData } from "@/app/(landing)/content/faq-data";
import type { PricingCatalog } from "@/lib/api/types";

export function FullLandingPage({
  pricing,
}: {
  pricing: PricingCatalog | null;
}) {
  return (
    <>
      <FAQSchema faqs={[...homeFaqData]} />
      <HeroSection />
      <WhatIsTrueCastingSection />
      <AudienceSplitSection />
      <TalentShowcaseSection />
      <HowItWorksSection />
      <SafetySection />
      <PricingSummarySection pricing={pricing} />
      <FAQSection
        faqs={homeFaqData}
        eyebrow="The fine print"
        title="Questions, answered."
        seeAllLink={{ label: "See all questions", href: "/faq" }}
        className="border-t border-border/60"
      />
      <ClosingSplitCta />
    </>
  );
}
