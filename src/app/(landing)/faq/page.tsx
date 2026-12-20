/** FAQ page (/faq, §11.4): shared 29 categorized FAQs with search, tabs, and FAQPage JSON-LD. */
import type { Metadata } from "next";
import { FaqDirectory } from "@/components/faq/faq-directory";
import { CtaBand } from "@/components/landing/marketing-kit";
import { FAQSchema } from "@/components/seo/faq-schema";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";
import { faqData } from "@/seed/demo/content/faq-data";

export const metadata: Metadata = generateMetadata({
  title: "FAQ for Talent, Companies and Guardians",
  description: `Find answers to frequently asked questions about ${project.name} profiles, applying to listings, company verification, chat credits, safety and guardian accounts.`,
  canonical: "/faq",
});

export default function FAQPage() {
  return (
    <>
      <FAQSchema faqs={faqData} />
      <FaqDirectory />
      <CtaBand variant="default" />
    </>
  );
}
