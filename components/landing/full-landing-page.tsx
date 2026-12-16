/**
 * Home `/` composition (Server Component). The (landing) layout already wraps
 * this in LandingShell; wrapping it again nests a second fixed scroller and
 * clips the page. Each section animates its own parts on scroll (landing.css).
 */
import { FAQSection } from "@/components/faq/faq-section";
import { HeroSection } from "@/components/landing/hero-section";
import {
  AudienceSplitSection,
  ClosingSplitCta,
  PricingSummarySection,
  TalentShowcaseSection,
  WhatIsTrueCastingSection,
} from "@/components/landing/home-sections";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { SafetySection } from "@/components/landing/safety-section";
import { FAQSchema } from "@/components/seo/faq-schema";
import type { PricingCatalog } from "@/lib/api/types";
import { homeFaqData } from "@/seed/demo/content/faq-data";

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
