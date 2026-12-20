/**
 * About page (/about, MARKETING_BLUEPRINT §1.1, §3.3, §4.1):
 * Hero over IMG-ABT-01, Mission (uses canonical §1.1 sentence), 4 principles,
 * Where we're starting (absorbs "Made in Hyderabad"), Press and partnerships card, CTA.
 */
import type { Metadata } from "next";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  CtaBand,
  DisplayHeading,
  Eyebrow,
  FeatureCard,
  Section,
  SectionHeader,
  SplitFeature,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { Mail } from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { getRequiredSiteUrl } from "@/lib/site-config";

export const metadata: Metadata = generateMetadata({
  title: "About Our Hyderabad Casting Marketplace",
  description: `Learn why ${project.name} built a Hyderabad casting marketplace for actors, creators and crew, and how its verified companies post casting calls and brand deals.`,
  canonical: "/about",
});

const beliefs = [
  {
    title: "Free for talent",
    body: "Joining, building a profile and applying are free. We take nothing from talent pay.",
  },
  {
    title: "Verified companies and talent",
    body: "Every company submits business proof and every talent completes an ID check before applying or posting.",
  },
  {
    title: "Safety by mechanism",
    body: "Masked contacts until selected, company-started chats, automated abuse flagging and guardian-run accounts are built into the app.",
  },
  {
    title: "Honest proof",
    body: "No invented counts, fake reviews or unverified claims. Every listing is checked by a person before it goes live.",
  },
] as const;

export default function AboutPage() {
  const siteUrl = getRequiredSiteUrl();

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    mainEntity: {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: project.name,
      legalName: project.legalName,
      description: project.description,
      url: siteUrl,
      areaServed: "Hyderabad, India",
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: project.supportEmail,
        availableLanguage: ["English"],
      },
    },
  };

  return (
    <>
      <JsonLd data={organizationSchema} />

      {/* 1. Hero over IMG-ABT-01 */}
      <section className="tc-stage relative overflow-x-clip pb-16 pt-28 md:pb-24 md:pt-36">
        <div aria-hidden className="tc-grain-layer" />
        <div className="relative z-10 mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
          <Breadcrumbs
            items={[{ name: "About", url: "/about" }]}
            className="mb-8"
          />
          <Eyebrow className="mb-5">About us</Eyebrow>
          <DisplayHeading size="lg" className="max-w-4xl">
            A casting marketplace built in Hyderabad.
          </DisplayHeading>
          <div className="mt-12">
            <LandingMedia
              id="IMG-ABT-01"
              preload
              sizes="(max-width: 1200px) 100vw, 1200px"
            />
          </div>
        </div>
      </section>

      {/* 2. Mission */}
      <Section className="border-t border-border/60">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <DisplayHeading as="h2" size="md">
              Our mission
            </DisplayHeading>
          </div>
          <div className="space-y-6 text-lg leading-[1.6] text-muted-foreground lg:col-span-7">
            <p className="font-medium text-foreground">{project.description}</p>
            <p>
              Today that work moves through WhatsApp forwards, unverified posts
              and personal numbers shared with strangers. It leaves new talent
              out and puts young talent at risk. We think that&apos;s fixable
              with good product and clear rules.
            </p>
          </div>
        </div>
      </Section>

      {/* 3. What we believe */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader eyebrow="Principles" title="What we believe" />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {beliefs.map((item, i) => (
            <FeatureCard
              key={item.title}
              eyebrow={String(i + 1).padStart(2, "0")}
              title={item.title}
              body={item.body}
            />
          ))}
        </div>
      </Section>

      {/* 4. Made in Hyderabad */}
      <Section className="border-t border-border/60">
        <SplitFeature
          eyebrow="Made here"
          title="Built in Hyderabad, for Telugu cinema and the creators around it."
          body="Hyderabad is home to one of India's biggest film industries, a growing streaming (OTT) scene and thousands of creators. We're starting here in English today, with Telugu and Hindi support and more cities coming next."
          bullets={[
            "In English today; Telugu and Hindi coming soon",
            "Listings filtered by city and language",
            "More cities coming after Hyderabad",
          ]}
          media={
            <LandingMedia
              id="IMG-ABT-02"
              sizes="(max-width: 1024px) 100vw, 560px"
            />
          }
        />
      </Section>

      {/* 5. Press and partnerships */}
      <Section className="border-t border-border/60 py-14 md:py-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] border border-border bg-card p-8 md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Press and partnerships
            </h2>
            <p className="mt-2 text-base text-muted-foreground">
              Writing about us or want to partner? Write to{" "}
              <a
                href={`mailto:${project.supportEmail}`}
                className="font-semibold text-accent-text underline underline-offset-4"
              >
                {project.supportEmail}
              </a>
              .
            </p>
          </div>
          <a
            href={`mailto:${project.supportEmail}?subject=Press%20or%20Partnership`}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-border-strong bg-surface px-6 text-sm font-semibold text-foreground hover:bg-surface-2"
          >
            <Mail className="h-4 w-4" />
            Email us
          </a>
        </div>
      </Section>

      {/* 6. Final CTA */}
      <CtaBand variant="default" />
    </>
  );
}
