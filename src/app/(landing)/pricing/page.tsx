/**
 * Pricing & Credits page (/pricing, MARKETING_BLUEPRINT §0.8, §3.3, §4.2, §4.3, §4.5):
 * - All dynamic values read from GET /api/v1/public/pricing (never hardcoded)
 * - Credit packs/plans rendered only when payments are enabled (purchasesEnabled)
 * - Featured listings card hidden when admin hasn't enabled them
 * - Offer JSON-LD + FAQPage JSON-LD + Last updated note
 */
import type { Metadata } from "next";
import Link from "next/link";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  CtaBand,
  Eyebrow,
  PageHero,
  PrimaryLink,
  Section,
  SectionHeader,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { getFaqsByCategories } from "@/app/(landing)/content/faq-data";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Receipt,
  RefreshCw,
  Sparkles,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import type { PricingCatalog } from "@/lib/api/types";
import { formatPaise } from "@/lib/format";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { publicGet } from "@/lib/server/public-api";
import { getRequiredSiteUrl } from "@/lib/site-config";
import { unlockPricingLine } from "@/lib/unlock-pricing";

export const metadata: Metadata = generateMetadata({
  title: "Pricing and Chat Credits for Hiring Talent",
  description: `See ${project.name} pricing for talent and companies. Talent join and apply for free. Companies post and review applications free and use credits to start chats.`,
  canonical: "/pricing",
});

const pricingFaqs = [
  ...getFaqsByCategories(["Credits"]),
  {
    question: "Do I need credits to post a casting call or brand collab?",
    answer:
      "No. Companies can post, receive applications and review profiles for free. Credits are used to start a conversation.",
  },
];

const talentFeatures = [
  "Create your profile",
  "Apply to unlimited collabs and casting calls",
  "Negotiate and send audition videos",
  "Chat with companies once they reach out",
  "Track every application",
] as const;

const companyFeatures = [
  "Create your company account and verify business proof",
  "Post Brand Collabs and Casting Calls",
  "Receive applications",
  "View profiles, reels, photos, pitches and audition videos",
  "Search talent and build shortlists",
] as const;

/** Pricing comes from the API (GET /public/pricing), refreshed every 5 minutes. */
export const revalidate = 300;

function PaidCreditCatalog({ pricing }: { pricing: PricingCatalog }) {
  const packs = pricing.creditPacks;
  const plans = pricing.plans;
  if (!pricing.purchasesEnabled || (packs.length === 0 && plans.length === 0)) {
    return null;
  }

  return (
    <div className="space-y-6">
      {packs.length > 0 && (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-4">
          {packs.map((pack) => (
            <div
              key={pack.id}
              className="rounded-[20px] border border-border bg-card p-6"
            >
              <h3 className="text-lg font-semibold text-foreground">
                {pack.label}
              </h3>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {formatPaise(pack.totalPaise)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {pack.credits} credits &middot; incl.{" "}
                {formatPaise(pack.gstPaise)} GST
              </p>
            </div>
          ))}
        </div>
      )}
      {plans.length > 0 && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-[20px] border border-border-strong bg-surface-raised/65 p-6"
            >
              <h3 className="text-lg font-semibold text-foreground">
                {plan.label}
              </h3>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {formatPaise(plan.totalPaise)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {plan.creditsPerPeriod} credits per{" "}
                {plan.interval.toLowerCase()} &middot; incl. GST
              </p>
            </div>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">
        Prices include GST at {pricing.gstRateBps / 100}%.
      </p>
    </div>
  );
}

function FeaturedListingCard({ pricing }: { pricing: PricingCatalog | null }) {
  const products = pricing?.promotions ?? [];
  if (!pricing?.featuredListingsEnabled || products.length === 0) {
    return null;
  }
  return (
    <div className="flex items-start gap-4 rounded-[20px] border border-border bg-surface-raised/60 p-6 md:items-center">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-(--spotlight)/40 bg-(--spotlight-soft) text-(--spotlight-ink)">
        <Sparkles className="h-5 w-5" />
      </div>
      <div>
        <h3 className="text-base font-semibold text-foreground">
          Promote a post
        </h3>
        <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
          {products.map((p) => (
            <li key={p.code}>
              {p.label}: {formatPaise(p.totalPaise)} incl. GST
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default async function PricingPage() {
  const pricing = await publicGet<PricingCatalog>("/public/pricing", {
    revalidate: 300,
  });
  const baseUrl = getRequiredSiteUrl();
  const purchasesEnabled = Boolean(pricing?.purchasesEnabled);
  const signupCredits = pricing?.signupFreeCredits;
  const unlockCost = pricing?.unlockCost;
  const refundHours = pricing?.refundWindowHours;

  const creditSteps = [
    {
      icon: Coins,
      title:
        typeof unlockCost === "number"
          ? `${unlockCost} ${unlockCost === 1 ? "credit" : "credits"} = 1 chat`
          : "1 credit = 1 chat",
      body: `Use credits to start a text chat with one talent about one post. ${unlockPricingLine(pricing ?? undefined)}. Keep chatting about that post at no extra cost.`,
    },
    {
      icon: RefreshCw,
      title:
        typeof refundHours === "number"
          ? `No reply within ${refundHours} hours?`
          : "Automatic no-reply refund",
      body:
        typeof refundHours === "number"
          ? "The credit automatically returns to your company wallet."
          : "If the talent doesn't reply within the refund window, the credit goes back to your wallet automatically.",
    },
    {
      icon: Receipt,
      title: "Wallet and GST invoices",
      body: "See your balance, every credit spent or refunded, and GST invoices in your wallet.",
    },
  ] as const;

  const offerSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `Pricing · ${project.name}`,
    url: `${baseUrl}/pricing`,
    mainEntity: [
      {
        "@type": "Offer",
        name: "Talent membership",
        price: "0",
        priceCurrency: "INR",
        description:
          "Free for actors, creators and crew to join, build a profile, and apply.",
      },
      {
        "@type": "Offer",
        name: "Company posting and applicant review",
        price: "0",
        priceCurrency: "INR",
        description:
          "Free for verified companies to post opportunities and review applicants. Credits are used only to start a chat.",
      },
    ],
  };

  return (
    <>
      <JsonLd data={offerSchema} />
      <FAQSchema faqs={pricingFaqs} />

      {/* 1. Centered Hero */}
      <PageHero
        align="center"
        eyebrow="Pricing"
        title="Pricing that’s free for talent. Pay only to talk."
        lead="Talent never pay. Companies post, receive applications and review profiles for free, and use credits only when they want to start a conversation."
      >
        <div className="flex flex-col items-center gap-2">
          <Breadcrumbs items={[{ name: "Pricing", url: "/pricing" }]} />
          <p className="text-xs text-muted-foreground">
            Last updated: November 28, 2026
          </p>
        </div>
      </PageHero>

      {/* 2. Two plan columns */}
      <Section className="pt-0">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Talent column */}
          <div className="flex flex-col justify-between rounded-[24px] border border-border bg-card p-8 md:p-10">
            <div>
              <p className="text-sm font-semibold text-accent-text">Talent</p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-foreground">
                &#8377;0 &middot; Free
              </h2>
              <ul className="mt-8 space-y-3.5">
                {talentFeatures.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-[15px] text-foreground/90"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-10 space-y-3 pt-4">
              <PrimaryLink href="/auth/signup" className="w-full">
                Create your free profile
                <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
              <p className="text-center text-xs text-muted-foreground">
                Learn more on{" "}
                <Link
                  href="/talent"
                  className="font-semibold text-accent-text hover:underline"
                >
                  For talent
                </Link>
                .
              </p>
            </div>
          </div>

          {/* Companies column */}
          <div className="flex flex-col justify-between rounded-[24px] border border-border-strong bg-surface-raised/65 p-8 md:p-10">
            <div>
              <p className="text-sm font-semibold text-accent-text">
                Companies
              </p>
              <h2 className="mt-2 font-display text-4xl font-bold tracking-tight text-foreground">
                Free to post &amp; review
              </h2>
              <ul className="mt-8 space-y-3.5">
                {companyFeatures.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 text-[15px] text-foreground/90"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-10 space-y-3 pt-4">
              <p className="text-xs font-medium text-muted-foreground">
                {typeof signupCredits === "number"
                  ? `${signupCredits} free credits when you're verified`
                  : "Free sign-up credits when you're verified"}
              </p>
              <PrimaryLink href="/auth/signup" className="w-full">
                Post an opportunity free
                <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
              <p className="text-center text-xs text-muted-foreground">
                Explore{" "}
                <Link
                  href="/companies"
                  className="font-semibold text-accent-text hover:underline"
                >
                  For companies
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* 3. How credits work */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-8 lg:col-span-7">
            <SectionHeader
              eyebrow="How credits work"
              title="Spend credits when you start a chat."
              className="mb-0 md:mb-0"
            />

            <div className="space-y-5">
              {creditSteps.map((step) => (
                <div
                  key={step.title}
                  className="flex items-start gap-4 rounded-[20px] border border-border bg-card p-5"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-raised text-accent">
                    <step.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">
                      {step.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <LandingMedia
              id="IMG-HOME-07"
              sizes="(min-width: 1280px) 480px, (min-width: 1024px) 40vw, 100vw"
            />
          </div>
        </div>
      </Section>

      {/* 4. Free credits on verification + Featured listings (when enabled) + Live Packs (when payments are live) */}
      <Section className="border-t border-border/60">
        <div className="space-y-6">
          <div className="rounded-[24px] border border-border bg-card p-8 md:p-10">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-2xl space-y-2.5">
                <Eyebrow>Verification credits</Eyebrow>
                <h3 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                  {typeof signupCredits === "number"
                    ? `${signupCredits} free credits when your company is verified.`
                    : "Free credits when your company is verified."}
                </h3>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {purchasesEnabled
                    ? "Start hiring with your verification credits, then top up with credit packs or plans in your company wallet."
                    : "Start hiring right away with your verification credits. Paid credit packs are turned off in this version."}
                </p>
              </div>
              <Link
                href="/auth/signup"
                className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-border-strong bg-surface px-7 text-sm font-semibold text-foreground transition-colors hover:bg-surface-2"
              >
                <span>Verify your company</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {pricing ? <PaidCreditCatalog pricing={pricing} /> : null}
          <FeaturedListingCard pricing={pricing} />
        </div>
      </Section>

      {/* 5. Pricing FAQ */}
      <FAQSection
        faqs={pricingFaqs}
        eyebrow="Pricing FAQ"
        title="Questions about credits."
        className="border-t border-border/60"
      />

      {/* 6. Final CTA */}
      <CtaBand variant="companies" />
    </>
  );
}
