/**
 * Casting Calls page (/casting-calls, MARKETING_BLUEPRINT §0, §3.3, §4.2, §4.3):
 * Full-bleed dark hero with UI-CC-01 card, Verified company rule, Read disclosures
 * before applying, Audition tracking status line, For casting teams, Service JSON-LD, and FAQ.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import { ListingShareLinks } from "@/app/(landing)/components/listing-share-links";
import {
  CtaBand,
  DisplayHeading,
  FeatureCard,
  PageHero,
  PrimaryLink,
  Section,
  SectionHeader,
  SplitFeature,
  StatusPill,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { getFaqsByTag } from "@/app/(landing)/content/faq-data";
import { ArrowRight, Coins, Filter, Video } from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { getRequiredSiteUrl } from "@/lib/site-config";

export const metadata: Metadata = generateMetadata({
  title: "Casting Calls in Hyderabad for Film & OTT",
  description:
    "Find casting calls in Hyderabad for Telugu films, OTT projects and ads from verified companies. See role details and submit audition videos from your phone.",
  canonical: "/casting-calls",
});

const castingFaqs = getFaqsByTag("casting", 4);

const auditionStages = [
  "Uploading",
  "Uploaded",
  "Submitted",
  "Viewed",
] as const;

export default function CastingCallsPage() {
  const baseUrl = getRequiredSiteUrl();

  const serviceSchema = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: `${project.name} Casting Calls`,
    serviceType: "Film, OTT and advertising casting call marketplace",
    provider: { "@id": `${baseUrl}/#organization` },
    areaServed: "Hyderabad, India",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
      description:
        "Free for actors and film crew to join and apply to casting calls.",
    },
  };

  return (
    <>
      <JsonLd data={serviceSchema} />
      <FAQSchema faqs={castingFaqs} />

      {/* 1. Hero */}
      <PageHero
        tone="photo"
        backdropId="IMG-CC-01"
        eyebrow="Casting Calls"
        title="Casting calls in Hyderabad for film, OTT and ads."
        lead="True Casting connects actors, models, dancers, anchors, voice artists and film crew in Hyderabad with verified production houses, casting directors and ad agencies. Every casting call shows the role, dates, pay status and scene disclosures before you apply, and you can send your audition video from your phone."
        primaryCta={{
          label: "Find casting calls",
          href: "/auth/signup",
        }}
        secondaryCta={{
          label: "Post a casting call",
          href: "/companies",
        }}
        media={
          <div className="mx-auto w-full max-w-[300px] lg:ml-auto lg:pt-12">
            <ProductScreen id="UI-CC-01" />
          </div>
        }
      >
        <Breadcrumbs
          items={[{ name: "Casting Calls", url: "/casting-calls" }]}
          className="text-white/70 [&_a]:text-white/70 [&_a:hover]:text-white [&_span]:text-white"
        />
      </PageHero>

      <ListingShareLinks type="CASTING" />

      {/* 2. Verified only */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mx-auto mb-8 max-w-[200px]">
            <LandingMedia id="IMG-CC-02" sizes="200px" />
          </div>
          <DisplayHeading as="h2" size="md">
            Every company is verified before it can post anything.
          </DisplayHeading>
          <p className="mt-5 text-lg leading-[1.6] text-muted-foreground">
            Companies verify their work email and upload their business proof
            before they can publish any casting call. Every listing is also
            reviewed by a person before it goes live, and nobody ever asks you
            for money or your phone number first.
          </p>
        </div>
      </Section>

      {/* 3. Read before you apply */}
      <Section className="border-t border-border/60">
        <SplitFeature
          title="No surprises on set."
          body="Each casting call lists the role, age range, look, language and dates, plus scene and content disclosures, before you apply. Child roles carry an on-set guardian notice, and child profiles stay hidden until guardian consent is approved."
          link={{ label: "Parents & guardians", href: "/guardians" }}
          media={<ProductScreen id="UI-CC-02" />}
        />
      </Section>

      {/* 4. Your audition, tracked */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SplitFeature
          mediaPosition="left"
          title="Audition from your phone."
          body="Record in the app or upload a take you already have. If the upload fails, retry in one tap. You'll see the moment the casting team views it."
          media={
            <LandingMedia
              id="IMG-CC-03"
              sizes="(max-width: 1024px) 100vw, 540px"
            />
          }
        >
          <div className="space-y-3 rounded-[20px] border border-border bg-card p-5">
            <div className="flex flex-wrap items-center gap-2">
              {auditionStages.map((stage, i) => (
                <div key={stage} className="flex items-center gap-2">
                  <StatusPill status={stage} />
                  {i < auditionStages.length - 1 ? (
                    <span aria-hidden className="text-xs text-muted-foreground">
                      &rarr;
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <StatusPill status="Failed" />
              <span>&rarr; Retry in one tap without losing your take</span>
            </div>
          </div>
        </SplitFeature>
      </Section>

      {/* 5. For casting teams */}
      <Section className="border-t border-border/60">
        <SectionHeader title="Built for casting directors and production teams." />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <FeatureCard
            icon={<Video className="h-5 w-5" />}
            title="Audition videos attached to every application"
            body="Watch self-tapes beside each actor's photos, physical profile and day rate without chasing links."
          />
          <FeatureCard
            icon={<Filter className="h-5 w-5" />}
            title="Roles, instructions and shortlists"
            body="Define multiple roles per listing, add clear audition instructions, and filter applicants in seconds."
          />
          <FeatureCard
            icon={<Coins className="h-5 w-5" />}
            title="Free to post and review"
            body="Post casting calls and review every applicant for free. Spend one credit only to start a chat."
          />
        </div>

        <div className="mt-10 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <PrimaryLink href="/auth/signup">
            Post a casting call
            <ArrowRight className="h-4 w-4" />
          </PrimaryLink>
          <span className="text-sm text-muted-foreground">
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
          </span>
        </div>
      </Section>

      {/* 6. FAQ & CTA */}
      <FAQSection
        faqs={castingFaqs}
        eyebrow="Casting Calls FAQ"
        title="Questions about casting calls."
        className="border-t border-border/60"
      />
      <CtaBand variant="default" />
    </>
  );
}
