/** FAQ page (/faq, §11.4): shared 29 categorized FAQs with search, tabs, and FAQPage JSON-LD. */
import type { Metadata } from "next";
import { CtaBand } from "@/app/(landing)/components/marketing-kit";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { faqData } from "@/app/(landing)/content/faq-data";
import { FaqDirectory } from "@/app/(landing)/faq/components/faq-directory";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";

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
