/**
 * Brand Collabs page (/brand-collabs, MARKETING_BLUEPRINT §0, §3.3, §4.2, §4.3):
 * Covers Paid/Barter/Affiliate/Reimbursement models, what's in every brief,
 * 5-step talent flow, ASCI #ad disclosure protection, verified brand post CTA, Service JSON-LD, and FAQ.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import { ListingShareLinks } from "@/app/(landing)/components/listing-share-links";
import {
  CtaBand,
  FeatureCard,
  PageHero,
  PrimaryLink,
  Section,
  SectionHeader,
  SplitFeature,
  StepTimeline,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { getFaqsByTag } from "@/app/(landing)/content/faq-data";
import { ArrowRight, Megaphone, ShieldCheck } from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { getRequiredSiteUrl } from "@/lib/site-config";

export const metadata: Metadata = generateMetadata({
  title: "Brand Collaborations for Hyderabad Creators",
  description:
    "Find brand collaborations in Hyderabad with verified brands and agencies. See compensation, deliverables and ad disclosures before you apply for a brief.",
  canonical: "/brand-collabs",
});

const collabFaqs = getFaqsByTag("collab", 4);

const collabTypes = [
  {
    title: "Paid",
    body: "A fixed fee with budget range shown before you apply.",
  },
  {
    title: "Barter",
    body: "Products or services with item and value shown up front.",
  },
  {
    title: "Affiliate",
    body: "Earn commission on sales with terms shown before applying.",
  },
  {
    title: "Reimbursement",
    body: "The brand covers your costs up to a clear cap in return for content.",
  },
] as const;

const collabSteps = [
  {
    title: "Find matching collabs",
    description: "Filter by pay type, platform, city and language.",
  },
  {
    title: "Apply with quote and pitch",
    description: "Your Creator tab attaches automatically with your rate card.",
  },
  {
    title: "Get shortlisted",
    description: "Follow your status from Applied to Shortlisted in real time.",
  },
  {
    title: "Chat and agree deliverables",
    description: "Lock amount, deliverables and dates in writing inside chat.",
  },
  {
    title: "Post and share the live link",
    description: "Publish your content and share the live link in chat.",
  },
] as const;

export default function BrandCollabsPage() {
  const baseUrl = getRequiredSiteUrl();

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${project.name} Brand Collabs`,
    serviceType: "Influencer marketing and brand collaboration marketplace",
    provider: { "@id": `${baseUrl}/#organization` },
    areaServed: "Hyderabad, India",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
      description:
        "Free for creators to join and apply to brand collaborations.",
    },
  };

  return (
    <>
      <JsonLd data={serviceSchema} />
      <FAQSchema faqs={collabFaqs} />

      {/* 1. Hero */}
      <PageHero
        eyebrow="Brand Collabs"
        title="Brand collaborations for creators in Hyderabad."
        lead="True Casting Brand Collabs connect creators in Hyderabad with verified brands and agencies for paid, barter, affiliate and reimbursement work. Every brief shows the pay type, deliverables, shoot dates and #ad disclosure before you apply, and your contact details stay hidden until you're selected."
        primaryCta={{
          label: "Find brand collabs",
          href: "/auth/signup",
        }}
        secondaryCta={{
          label: "Post a collab free",
          href: "/companies",
        }}
        media={
          <div className="relative mx-auto max-w-[440px] pb-6">
            <LandingMedia
              id="IMG-BC-01"
              preload
              sizes="(max-width: 1024px) 92vw, 440px"
            />
            <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-8 sm:-left-10 sm:w-[270px]">
              <ProductScreen id="UI-BC-01" className="max-w-none" />
            </div>
          </div>
        }
      >
        <Breadcrumbs
          items={[{ name: "Brand Collabs", url: "/brand-collabs" }]}
        />
      </PageHero>

      <ListingShareLinks type="COLLAB" />

      {/* 2. Four ways to collaborate */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader title="Four ways brands pay. Shown before you apply." />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {collabTypes.map((item, i) => (
            <FeatureCard
              key={item.title}
              eyebrow={String(i + 1).padStart(2, "0")}
              title={item.title}
              body={item.body}
            />
          ))}
        </div>
      </Section>

      {/* 3. What's in every brief */}
      <Section className="border-t border-border/60">
        <SplitFeature
          title="Every brief tells you what you need to know."
          bullets={[
            "Verified brand, product and campaign goal",
            "Platform and format: Reel, Short, story or post",
            "Deliverables, usage and shoot dates",
            "Pay type and budget range",
            "The #ad disclosure you accept when applying",
          ]}
          media={
            <div className="space-y-6">
              <ProductScreen id="UI-BC-01" />
              <div className="hidden lg:block">
                <LandingMedia id="IMG-BC-02" sizes="440px" />
              </div>
            </div>
          }
        />
      </Section>

      {/* 4. How it works (talent) */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader
          eyebrow="Creator flow"
          title="From discovery to live link."
        />
        <StepTimeline steps={collabSteps} layout="horizontal" />
      </Section>

      {/* 5. #ad, done right */}
      <Section className="border-t border-border/60">
        <div className="rounded-[24px] border border-(--spotlight)/60 bg-(--spotlight-soft)/55 p-8 md:p-12">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:gap-8">
            <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-(--spotlight)/40 bg-background text-(--spotlight-ink)">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div className="space-y-3">
              <h3 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Clear #ad disclosure protects you and the brand.
              </h3>
              <p className="max-w-3xl text-base leading-[1.6] text-foreground/85 md:text-lg">
                Every Brand Collab shows the ASCI #ad disclosure, and you accept
                it when you apply. Your audience knows it&apos;s a partnership,
                and you stay on the right side of advertising rules.
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* 6. For brands */}
      <section className="border-y border-border bg-surface-raised/50 py-10">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-6 px-6 sm:px-8 md:flex-row md:items-center lg:px-12">
          <div className="flex items-start gap-4">
            <div className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-accent">
              <Megaphone className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <p className="max-w-2xl text-base font-medium leading-relaxed text-foreground">
                Looking for creators? Every company is verified with business
                proof before it can post anything, then posting and reviewing
                applicants are free.
              </p>
              <p className="text-sm text-muted-foreground">
                Explore{" "}
                <Link
                  href="/talent"
                  className="font-semibold text-accent-text hover:underline"
                >
                  For talent
                </Link>
                ,{" "}
                <Link
                  href="/companies"
                  className="font-semibold text-accent-text hover:underline"
                >
                  For companies
                </Link>{" "}
                and{" "}
                <Link
                  href="/safety"
                  className="font-semibold text-accent-text hover:underline"
                >
                  Trust &amp; Safety
                </Link>
                .
              </p>
            </div>
          </div>
          <PrimaryLink href="/auth/signup" className="shrink-0">
            Post a collab free
            <ArrowRight className="h-4 w-4" />
          </PrimaryLink>
        </div>
      </section>

      {/* 7. FAQ & CTA */}
      <FAQSection
        faqs={collabFaqs}
        eyebrow="Brand Collabs FAQ"
        title="Questions about collabs."
      />
      <CtaBand variant="default" />
    </>
  );
}
