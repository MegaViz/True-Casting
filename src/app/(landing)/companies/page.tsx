/**
 * For Companies page (/companies, MARKETING_BLUEPRINT §0, §3.3, §4.2):
 * Covers company types, Without vs With comparison, manual verification, 3-step posting,
 * free applicant review, talent search, masked chat & terms, live pricing teaser,
 * optional web access note, company FAQ, and company CTA.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CompaniesHero } from "@/app/(landing)/companies/components/companies-hero";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  CompareTable,
  CtaBand,
  DisplayHeading,
  Eyebrow,
  FeatureCard,
  Section,
  SectionHeader,
  SplitFeature,
  StatusPill,
  StepTimeline,
  StickyMobileCta,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { getFaqsByCategories } from "@/app/(landing)/content/faq-data";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Coins,
  Laptop,
  Lock,
} from "@/components/ui/icons";
import { features } from "@/config/features";
import type { PricingCatalog } from "@/lib/api/types";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { publicGet } from "@/lib/server/public-api";

export const metadata: Metadata = generateMetadata({
  title: "Hire Actors, Creators & Crew in Hyderabad",
  description:
    "Hire talent in Hyderabad for films, ads and brand campaigns. Post casting calls and brand collabs for free, review applicants and use credits to start a chat.",
  canonical: "/companies",
});

export const revalidate = 300;

const companyFaqs = getFaqsByCategories(["Companies", "Credits"], 6);

const builtForTypes = [
  {
    type: "D2C brands",
    line: "Find creators who already speak to your customers.",
  },
  {
    type: "Ad agencies",
    line: "Cast faces and voices for client campaigns without the chaos.",
  },
  {
    type: "Production houses",
    line: "Fill lead, supporting and background roles from one list.",
  },
  {
    type: "OTT teams",
    line: "Cast streaming shows and promos with audition videos up front.",
  },
  {
    type: "Casting directors",
    line: "Run every call, shortlist and audition in one place.",
  },
] as const;

const compareRows = [
  {
    without: "Posting in WhatsApp groups and hoping the right people see it",
    withPlatform:
      "Your opportunity reaches matching talent by category, city and language",
  },
  {
    without: "Hundreds of DMs with no profile, no reel, no rate",
    withPlatform:
      "Every application arrives with a profile, reels or photos, a quote and a pitch",
  },
  {
    without: "Asking each actor to send an audition video",
    withPlatform: "Audition videos come attached to casting applications",
  },
  {
    without: "Spreadsheets to track who you liked",
    withPlatform:
      "Shortlist, decline and select with a clear status for each applicant",
  },
  {
    without: "Sharing your number with everyone who applies",
    withPlatform:
      "Contacts stay masked until you select someone, for both sides",
  },
  {
    without: "Paying for leads that never answer",
    withPlatform:
      "One credit per chat, refunded if there's no reply in 72 hours",
  },
] as const;

const postSteps = [
  {
    title: "Basics",
    description:
      "Choose Brand Collab or Casting Call, add a title, city, language and dates.",
  },
  {
    title: "Requirements",
    description:
      "Who you need: categories, age, gender, platforms, physical details or audience size. Add scene and content disclosures for casting calls.",
  },
  {
    title: "Budget and publish",
    description:
      "Pay type and budget, the #ad disclosure for collabs, then preview and submit.",
  },
] as const;

export default async function CompaniesPage() {
  const pricing = await publicGet<PricingCatalog>("/public/pricing", {
    revalidate: 300,
  });

  const signupCredits = pricing?.signupFreeCredits;
  const unlockCost = pricing?.unlockCost;
  const refundHours = pricing?.refundWindowHours;

  const verificationSteps = [
    "Verify your work email with a code",
    "Upload your GSTIN and business proof",
    "Our verification team reviews your documents",
    typeof signupCredits === "number"
      ? `Get your verified badge and ${signupCredits} free credits`
      : "Get your verified badge and free sign-up credits",
  ] as const;

  return (
    <>
      <FAQSchema faqs={companyFaqs} />

      {/* 1. Hero: full-bleed casting room backdrop + interactive Casting Desk console */}
      <CompaniesHero unlockCost={unlockCost} refundHours={refundHours} />
      <div id="page-hero-sentinel" aria-hidden className="h-px w-full" />

      {/* 2. Built for (5 company types) */}
      <Section className="border-t border-border/60 bg-surface-raised/35" wide>
        <SectionHeader title="Built for the people who hire talent in Hyderabad." />

        <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide lg:grid lg:grid-cols-5 lg:overflow-visible lg:pb-0">
          {builtForTypes.map((item) => (
            <div
              key={item.type}
              className="min-w-[240px] shrink-0 rounded-[20px] border border-border bg-card p-6 lg:min-w-0"
            >
              <h3 className="text-lg font-semibold text-foreground">
                {item.type}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {item.line}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          Hiring creators or actors? Read about{" "}
          <Link
            href="/brand-collabs"
            className="font-semibold text-accent-text hover:underline"
          >
            Brand Collabs
          </Link>{" "}
          and{" "}
          <Link
            href="/casting-calls"
            className="font-semibold text-accent-text hover:underline"
          >
            Casting Calls
          </Link>
          .
        </p>
      </Section>

      {/* 3. Without vs with */}
      <Section className="border-t border-border/60">
        <SectionHeader title="Less chasing. More casting." />
        <CompareTable rows={compareRows} />
      </Section>

      {/* 4. Post in three steps */}
      <Section
        id="post"
        className="border-t border-border/60 bg-surface-raised/35"
      >
        <SectionHeader
          eyebrow="Post an opportunity"
          title="A clear brief in three steps."
        />

        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            <StepTimeline
              steps={postSteps}
              layout="horizontal"
              className="lg:grid-cols-3"
            />
            <p className="rounded-[20px] border border-border bg-card p-5 text-[15px] leading-relaxed text-muted-foreground">
              Every opportunity is reviewed by a person before it goes live,
              then matching talent are notified.
            </p>
          </div>

          <div className="lg:col-span-5">
            <ProductScreen id="UI-COM-02" />
          </div>
        </div>
      </Section>

      {/* 5. Review applicants your way */}
      <Section className="border-t border-border/60">
        <SplitFeature
          title="Everything you need to decide, free to view."
          bullets={[
            "Full profiles with social stats, rates, reels and photos",
            "Audition videos and pitches attached to each application",
            "Search, filter and see counts per status for every post",
            "Accept or decline negotiation requests in one tap",
          ]}
          media={<ProductScreen id="UI-COM-03" />}
        />
      </Section>

      {/* 6. Talent search and shortlists */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SplitFeature
          mediaPosition="left"
          title="Don't wait for applications. Go find them."
          body="Search visible talent profiles with filters for category, city, language, age, gender and platform, and save the people you like to a shortlist for your next project."
          media={<ProductScreen id="UI-COM-04" />}
        />
      </Section>

      {/* 7. Chat, terms and hiring */}
      <Section className="border-t border-border/60">
        <SectionHeader title='From "hello" to "selected" in one chat.' />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <FeatureCard
            icon={<Coins className="h-5 w-5" />}
            title={
              typeof unlockCost === "number"
                ? `Start a chat with ${unlockCost} ${unlockCost === 1 ? "credit" : "credits"}`
                : "Start a chat with one credit"
            }
            body="Start a text chat with a talent for a specific post. It stays open for that post at no extra cost."
          >
            <div className="flex items-center justify-between rounded-xl border border-border bg-surface-raised/60 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Lock className="h-3.5 w-3.5" />
                Masked contacts
              </span>
              <span className="font-semibold text-foreground">
                {typeof unlockCost === "number"
                  ? `${unlockCost} ${unlockCost === 1 ? "credit" : "credits"}`
                  : "1 credit"}
              </span>
            </div>
          </FeatureCard>

          <FeatureCard
            icon={<CheckCircle2 className="h-5 w-5" />}
            title="Agree terms on record"
            body="Log the amount, deliverables and dates in an agreed-terms card both sides can see."
          >
            <div className="rounded-xl border border-border bg-surface-raised/60 px-3 py-2 text-xs text-muted-foreground">
              Amount &middot; Deliverables &middot; Dates
            </div>
          </FeatureCard>

          <FeatureCard
            icon={<BadgeCheck className="h-5 w-5" />}
            title="Select and wrap"
            body="Mark the talent as selected, decline the rest in bulk, and mark the post completed when the work is done."
          >
            <div className="flex items-center gap-2">
              <StatusPill status="Selected" />
              <StatusPill status="Declined" />
            </div>
          </FeatureCard>
        </div>

        <p className="mt-6 text-[13px] font-medium text-muted-foreground">
          Payments to talent are agreed in chat and made outside the app in this
          version.
        </p>
      </Section>

      {/* 8. Verification (velvet band) */}
      <Section id="verification" velvet>
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <Eyebrow className="text-(--spotlight)">Verification</Eyebrow>
            <DisplayHeading as="h2" size="md" className="text-[#F7F3EF]">
              Every company is verified before it can post anything.
            </DisplayHeading>
            <p className="text-base leading-[1.6] text-[#F7F3EF]/80 md:text-lg">
              Talent know that a verified badge means we have checked your
              business proof. That trust starts before you&apos;ve said a word.
            </p>

            <ol className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              {verificationSteps.map((step, i) => (
                <li
                  key={step}
                  className="flex items-start gap-3 rounded-[20px] border border-white/12 bg-white/[0.04] p-4"
                >
                  <span className="font-mono text-sm font-semibold text-(--spotlight)">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium text-[#F7F3EF]">
                    {step}
                  </span>
                </li>
              ))}
            </ol>

            <p className="text-sm leading-relaxed text-[#F7F3EF]/75">
              If we can&apos;t verify a document, we tell you why so you can
              upload again.
            </p>
          </div>

          <div className="lg:col-span-5">
            <LandingMedia
              id="IMG-COM-02"
              sizes="(max-width: 1024px) 100vw, 440px"
              onDark
            />
          </div>
        </div>
      </Section>

      {/* 9. Pricing teaser */}
      <Section>
        <div className="rounded-[24px] border border-border bg-card p-8 md:p-12">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-4">
              <h3 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Post free. Pay only to talk.
              </h3>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-foreground/90">
                <li className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  <span>Free to create an account</span>
                </li>
                <li className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  <span>Free to post opportunities</span>
                </li>
                <li className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-accent" />
                  <span>Free to review profiles and auditions</span>
                </li>
              </ul>
              <div className="inline-block rounded-r-xl border-l border-(--spotlight) bg-(--spotlight-soft) px-4 py-2.5 text-sm font-semibold text-(--spotlight-ink)">
                {typeof refundHours === "number"
                  ? `No reply in ${refundHours} hours? Your credit comes back.`
                  : "No reply? Your credit comes back automatically."}
              </div>
            </div>

            <Link
              href="/pricing"
              className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-7 text-sm font-semibold text-accent-ink transition-all hover:bg-accent-hover"
            >
              <span>See pricing</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </Section>

      {/* 10. Web access note (gated until Phase 2 company web access is live) */}
      {features.companyWebAccess ? (
        <section className="border-y border-border bg-surface-raised/50 py-6">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-4 px-6 sm:flex-row sm:items-center sm:px-8 lg:px-12">
            <p className="flex items-center gap-3 text-sm font-medium text-foreground">
              <Laptop className="h-4 w-4 shrink-0 text-accent" />
              <span>
                Hiring from a desk? Post, review applicants, search talent, chat
                and manage credits from your browser.
              </span>
            </p>
            <Link
              href="/auth/sign-in"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-accent-text hover:text-accent"
            >
              <span>Sign in on the web</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      ) : null}

      {/* 11. Company FAQ */}
      <FAQSection
        faqs={companyFaqs}
        eyebrow="Company FAQ"
        title="Questions from teams."
        className="border-t border-border/60"
      />

      {/* 12. Final CTA */}
      <CtaBand variant="companies" />

      <StickyMobileCta label="Post an opportunity free" href="/auth/signup" />
    </>
  );
}
