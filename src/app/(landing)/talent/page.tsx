/**
 * For Talent page (/talent, MARKETING_BLUEPRINT §0, §3.3, §4.2):
 * Covers zero fees, Brand Collabs vs Casting Calls links, one profile with Creator/Casting tabs,
 * phone auditions & negotiation, application status tracking, safety, 12 talent categories,
 * minor/guardian path, talent FAQ, and talent CTA.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  CtaBand,
  FeatureCard,
  PageHero,
  Section,
  SectionHeader,
  SplitFeature,
  StatusPill,
  StickyMobileCta,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { Reveal } from "@/app/(landing)/components/scroll-reveal";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { getFaqsByCategories } from "@/app/(landing)/content/faq-data";
import { TALENT_CATEGORIES } from "@/app/(landing)/utils/media";
import {
  ArrowRight,
  BadgeCheck,
  EyeOff,
  FileCheck2,
  Film,
  Flag,
  IdCard,
  LockKeyhole,
  Megaphone,
  ShieldCheck,
  Video,
} from "@/components/ui/icons";
import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Free Casting Calls & Brand Collabs for Talent",
  description:
    "Build a free profile for casting calls and brand collaborations. Apply to verified opportunities, send audition videos and track your applications in one place.",
  canonical: "/talent",
});

const talentFaqs = getFaqsByCategories(["Talent"], 6);

const freePledge = [
  {
    title: "Free to join",
    body: "Create your account and profile at no cost.",
  },
  {
    title: "Free to apply",
    body: "Apply to as many collabs and casting calls as you like.",
  },
  {
    title: "Your pay is yours",
    body: "Payment is agreed directly between you and the company, outside the app. We take nothing from it.",
  },
] as const;

const applyCards = [
  {
    title: "One-tap apply",
    body: "Your profile attaches itself. Add your quote and a short pitch about why you fit.",
  },
  {
    title: "Audition from your phone",
    body: "For casting calls, record or upload your audition video right in the app and follow it until the casting team has watched it.",
  },
  {
    title: "Negotiate in the open",
    body: "If the budget is low, send your preferred amount and a reason. The company accepts or declines, and you both see the outcome.",
  },
] as const;

const safetyRules = [
  {
    icon: BadgeCheck,
    title: "Every company is verified before it can post anything",
    body: "We check business documents before any company can publish a casting call or brand collab.",
  },
  {
    icon: IdCard,
    title: "Everyone is ID-checked before they can apply",
    body: "Talent complete an ID check (Aadhaar or PAN plus a selfie), reviewed by our team before applying.",
  },
  {
    icon: FileCheck2,
    title: "Read the disclosures first",
    body: "Scene requirements and content disclosures are shown before you apply. Brand collabs show the #ad rule.",
  },
  {
    icon: EyeOff,
    title: "Contacts hidden until you're selected",
    body: "Phone numbers, emails, handles and links are masked in chat until a company marks you selected.",
  },
  {
    icon: LockKeyhole,
    title: "No cold messages, no spam",
    body: "Only companies can start a chat, and it costs them a credit so you only hear from teams that are serious.",
  },
  {
    icon: Flag,
    title: "One tap to report or block",
    body: "Report a listing, profile or message. Our moderators review every report.",
  },
] as const;

export default function TalentPage() {
  return (
    <>
      <FAQSchema faqs={talentFaqs} />

      {/* 1. Hero (full-bleed photo backdrop with dark-left gradient) */}
      <PageHero
        tone="photo"
        backdropId="IMG-TAL-01"
        eyebrow="For talent"
        title="Find casting calls and brand collabs with one free profile."
        lead="One free profile. Apply to casting calls and brand collaborations from verified companies, and always know where you stand."
        primaryCta={{
          label: "Create your free profile",
          href: "/auth/signup",
        }}
        secondaryCta={{
          label: "See how it works",
          href: "#profile",
        }}
        noteItems={[
          "No joining fee",
          "No application fee",
          "No commission on your pay",
        ]}
      >
        <div className="pt-2">
          <Breadcrumbs
            items={[{ name: "For Talent", url: "/talent" }]}
            className="text-white/70 [&_a]:text-white/70 [&_a:hover]:text-white [&_span]:text-white"
          />
        </div>
      </PageHero>
      <div id="page-hero-sentinel" aria-hidden className="h-px w-full" />

      {/* 2. Free, really (thin hairline strip) */}
      <section className="border-b border-border bg-surface-raised/50">
        <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 divide-y divide-border px-6 sm:px-8 md:grid-cols-3 md:divide-x md:divide-y-0 lg:px-12">
          {freePledge.map((item) => (
            <div
              key={item.title}
              className="py-8 md:px-8 first:md:pl-0 last:md:pr-0"
            >
              <h2 className="text-lg font-semibold text-foreground">
                {item.title}
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. What you can apply to (Brand Collabs vs Casting Calls) */}
      <Section className="border-b border-border/60">
        <SectionHeader
          eyebrow="Two types of work"
          title="What you can apply to."
          lead="Both live in one feed, and your profile works for both."
        />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <FeatureCard
            icon={<Megaphone className="h-5 w-5" />}
            title="Brand Collabs"
            body="Paid, barter, affiliate or reimbursement work promoting brands on social media, with the #ad disclosure shown up front."
            link={{ label: "Explore Brand Collabs", href: "/brand-collabs" }}
          />
          <FeatureCard
            icon={<Film className="h-5 w-5" />}
            title="Casting Calls"
            body="Roles in films, streaming shows (OTT) and ads from verified companies, with scene disclosures and phone auditions."
            link={{ label: "Explore Casting Calls", href: "/casting-calls" }}
          />
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Want to see how companies pay?{" "}
          <Link
            href="/pricing"
            className="font-semibold text-accent-text hover:underline"
          >
            Read our pricing model
          </Link>
          .
        </p>
      </Section>

      {/* 4. One profile, two worlds */}
      <Section id="profile">
        <SplitFeature
          mediaPosition="left"
          eyebrow="Your profile"
          title="One profile. Ready for brands and casting teams."
          body="Pick every category that fits you (influencer, actor, model, dancer, anchor and more) and your profile shows the right details to the right company."
          footnote="We suggest a rate based on your profile. You always set the final number."
          media={<ProductScreen id="UI-TAL-01" />}
        >
          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            <div className="rounded-[20px] border border-border bg-card p-5">
              <h3 className="text-base font-semibold text-foreground">
                Creator tab
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Connect Instagram, YouTube or Facebook, add your niche and two
                sample reels, and set your rate card. Brands see your audience
                at a glance.
              </p>
            </div>
            <div className="rounded-[20px] border border-border bg-card p-5">
              <h3 className="text-base font-semibold text-foreground">
                Casting tab
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Add your height, body type and screen age, three photos and a
                showreel, the scenes you are comfortable with and your day rate.
                Casting teams see exactly what they need.
              </p>
            </div>
          </div>
        </SplitFeature>
      </Section>

      {/* 5. Apply your way */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader title="Apply in seconds. Stand out in the pitch." />

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="grid grid-cols-1 gap-5 lg:col-span-7">
            {applyCards.map((card, i) => (
              <Reveal key={card.title} delay={i * 70}>
                <FeatureCard
                  eyebrow={String(i + 1).padStart(2, "0")}
                  title={card.title}
                  body={card.body}
                />
              </Reveal>
            ))}
          </div>

          <div className="space-y-4 lg:col-span-5">
            <LandingMedia
              id="IMG-TAL-02"
              sizes="(max-width: 1024px) 100vw, 440px"
            />
            <div className="flex items-center justify-between rounded-[20px] border border-border bg-card px-5 py-4 text-sm">
              <span className="inline-flex items-center gap-2 font-medium text-foreground">
                <Video className="h-4 w-4 text-accent" />
                Audition upload status
              </span>
              <StatusPill status="Viewed" />
            </div>
          </div>
        </div>
      </Section>

      {/* 6. Know where you stand */}
      <Section className="border-t border-border/60">
        <SplitFeature
          title="No more applying into silence."
          body="Every application has a status and a timeline. You get notified the moment something changes."
          media={<ProductScreen id="UI-TAL-02" />}
        >
          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap items-center gap-2.5 rounded-[20px] border border-border bg-surface-raised/70 p-4">
              <StatusPill status="Applied" />
              <span aria-hidden className="text-muted-foreground">
                &rarr;
              </span>
              <StatusPill status="Shortlisted" />
              <span aria-hidden className="text-muted-foreground">
                &rarr;
              </span>
              <StatusPill status="Selected" />
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>or</span>
                <StatusPill status="Declined" />
              </span>
            </div>
            <p className="text-[15px] leading-relaxed text-muted-foreground">
              When a company wants to talk, they open a chat with you. You
              reply, agree the amount, deliverables and dates, and it is all
              logged in one card.
            </p>
          </div>
        </SplitFeature>
      </Section>

      {/* 7. Safety for talent (velvet band) */}
      <Section velvet>
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-14">
          <div className="space-y-8 lg:col-span-5">
            <SectionHeader
              eyebrow="Your safety"
              title="Built so you never have to share your number with a stranger."
              onDark
              className="mb-0 md:mb-0"
            />
            <div className="max-w-[300px]">
              <LandingMedia id="IMG-TAL-03" sizes="300px" onDark />
            </div>
            <div>
              <Link
                href="/safety"
                className="group inline-flex items-center gap-2 text-sm font-semibold text-(--spotlight) hover:text-white"
              >
                <span>How we keep talent safe</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {safetyRules.map((rule, i) => (
              <Reveal key={rule.title} delay={i * 55}>
                <FeatureCard
                  onDark
                  icon={<rule.icon className="h-5 w-5" />}
                  title={rule.title}
                  body={rule.body}
                />
              </Reveal>
            ))}
          </div>
        </div>
      </Section>

      {/* 8. Who can join (12 categories grid) */}
      <Section>
        <SectionHeader
          title="In front of the camera or behind it, there's a place for you."
          lead="Pick as many as fit. A dancer who also creates reels can show both."
        />

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {TALENT_CATEGORIES.map((category) => (
            <div
              key={category.label}
              className="overflow-hidden rounded-[20px] border border-border bg-card p-2.5 transition-colors hover:border-border-strong"
            >
              <LandingMedia
                id={category.mediaId}
                sizes="(max-width: 640px) 45vw, 240px"
                className="rounded-2xl"
              />
              <p className="px-2 pt-3 pb-1 text-sm font-semibold text-foreground">
                {category.label}
              </p>
            </div>
          ))}
        </div>
      </Section>

      {/* 9. Child artists -> guardians */}
      <Section className="border-t border-border/60 pt-16 md:pt-20">
        <div className="overflow-hidden rounded-[24px] border border-border bg-card p-6 md:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <LandingMedia
                id="IMG-GRD-02"
                sizes="(max-width: 1024px) 100vw, 540px"
              />
            </div>
            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-raised text-accent">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Under 18? Your parent or guardian runs the account.
              </h3>
              <p className="text-base leading-relaxed text-muted-foreground">
                Child artists join through a parent or guardian, who completes
                the ID check and consent. The profile stays hidden until that is
                approved, and every chat goes to the guardian.
              </p>
              <div className="pt-2">
                <Link
                  href="/guardians"
                  className="group inline-flex items-center gap-2 text-sm font-semibold text-accent-text hover:text-accent"
                >
                  <span>For parents and guardians</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </Section>

      {/* 10. Talent FAQ */}
      <FAQSection
        faqs={talentFaqs}
        eyebrow="Talent FAQ"
        title="Questions from talent."
        className="border-t border-border/60"
      />

      {/* 11. Final CTA (Talent variant) */}
      <CtaBand variant="talent" />

      {/* Mobile sticky CTA once hero scrolls out */}
      <StickyMobileCta label="Create your free profile" href="/auth/signup" />
    </>
  );
}
