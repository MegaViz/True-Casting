/**
 * Trust & Safety page (/safety, MARKETING_BLUEPRINT §0, §3.3, §4.2, §4.3, §4.5):
 * Velvet hero, 5 illustrated safety rules, ID verification, disclosures,
 * Report & block timeline + UI-SAF-01, What we will never do, 6 safety tips,
 * Safety FAQ (5) with FAQPage schema, Last updated note, and direct safety team contact.
 */
import type { Metadata } from "next";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  CtaBand,
  FeatureCard,
  PageHero,
  Section,
  SectionHeader,
  SplitFeature,
  StepTimeline,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { getFaqsByCategories } from "@/app/(landing)/content/faq-data";
import { SafetyTipsAccordion } from "@/app/(landing)/safety/components/safety-tips-accordion";
import type { LandingMediaId } from "@/app/(landing)/utils/media";
import {
  FileCheck2,
  IdCard,
  Mail,
  Megaphone,
  ShieldAlert,
  XCircle,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Casting Safety, Verification and Reporting",
  description: `Learn how ${project.name} protects talent through verified companies, hidden contact details, reporting tools, guardian accounts and casting call disclosures.`,
  canonical: "/safety",
});

const safetyFaqs = getFaqsByCategories(["Safety"], 5);

const fiveRules: readonly {
  title: string;
  body: string;
  mediaId: LandingMediaId;
}[] = [
  {
    title: "Every company is verified",
    body: "Work email verified by code, plus GSTIN and business proof reviewed by a person. Every company is verified before it can post anything, and a badge shows who is verified.",
    mediaId: "IMG-SAF-02",
  },
  {
    title: "Contact details stay hidden",
    body: "Phone numbers, emails, social handles and links are automatically masked in chat until you're selected for that opportunity.",
    mediaId: "IMG-SAF-03",
  },
  {
    title: "Companies start the chat",
    body: "Talent can't be cold-messaged. A company has to spend a credit to open a chat about a specific post. Chats are text-only: no images or files.",
    mediaId: "IMG-SAF-04",
  },
  {
    title: "Abusive messages are flagged automatically",
    body: "Offensive language is flagged to our safety team in real time, with the surrounding messages, so moderators can act fast.",
    mediaId: "IMG-SAF-05",
  },
  {
    title: "Minors are guardian-run",
    body: "A parent or guardian owns every child artist's account. Their profile stays hidden until guardian ID and consent are approved, hidden from unverified companies, and every chat goes to the guardian.",
    mediaId: "IMG-SAF-06",
  },
];

const reportSteps = [
  {
    title: "Report from any screen",
    description: "Report from any chat, profile or listing and pick a reason.",
  },
  {
    title: "Moderators review context",
    description: "Our moderators review it with the full context.",
  },
  {
    title: "Clear moderation action",
    description: "We act: dismiss, warn, suspend, block or remove the listing.",
  },
] as const;

const neverDo = [
  "Charge talent to join or apply.",
  "Show your phone number or email to a company before you're selected.",
  "Let an unverified company post any casting call or brand collab.",
  "Show a child's profile before their guardian's ID and consent are approved.",
  "Sell your personal data.",
] as const;

const safetyTips = [
  {
    title: `Never pay anyone to audition. Real casting calls on ${project.name} are free to apply to.`,
    detail:
      "If any account or message asks you for a registration fee, portfolio fee, or refundable deposit, report the listing immediately.",
  },
  {
    title: "Keep the conversation in the app until you're selected.",
    detail:
      "Keeping messages inside the app preserves automatic masking, moderation logs, and your agreed-terms record.",
  },
  {
    title: "Check the verified badge before you apply.",
    detail:
      "Every company on True Casting has its work email and business proof checked before any listing goes live.",
  },
  {
    title:
      "Take a friend or guardian to in-person auditions, and choose public or studio locations.",
    detail:
      "Legitimate teams welcome a companion or guardian and hold auditions at recognised studios or public offices.",
  },
  {
    title: "Read the scene and content disclosures before you apply.",
    detail:
      "Every casting call lists shoot conditions and scene requirements up front so you never walk into a surprise on set.",
  },
  {
    title: "Report anything that feels wrong. You don't need proof to report.",
    detail:
      "Two taps flag the chat, profile, or listing to our Trust & Safety team, and you can block the account immediately.",
  },
] as const;

export default function SafetyPage() {
  return (
    <>
      <FAQSchema faqs={safetyFaqs} />

      {/* 1. Hero (photo backdrop with backstage performer right) */}
      <PageHero
        tone="photo"
        backdropId="IMG-SAF-01"
        eyebrow="Trust & safety"
        title="How we make casting safer."
        lead="Every rule here is built into the app. Fake casting calls and unwanted messages stay out because both sides are checked and contacts stay hidden until you're selected."
      >
        <div className="flex flex-wrap items-center gap-4">
          <Breadcrumbs
            items={[{ name: "Trust & Safety", url: "/safety" }]}
            className="text-white/70 [&_a]:text-white/70 [&_a:hover]:text-white [&_span]:text-white"
          />
          <span className="text-xs text-white/60">
            Last updated: November 28, 2026
          </span>
        </div>
      </PageHero>

      {/* 2. Our five safety rules */}
      <Section>
        <SectionHeader
          eyebrow="How it works"
          title="Five rules built into the product."
        />

        <div className="space-y-16 md:space-y-24">
          {fiveRules.map((rule, i) => (
            <SplitFeature
              key={rule.title}
              mediaPosition={i % 2 === 0 ? "right" : "left"}
              eyebrow={`Rule ${String(i + 1).padStart(2, "0")}`}
              title={rule.title}
              body={rule.body}
              media={
                <LandingMedia
                  id={rule.mediaId}
                  sizes="(max-width: 1024px) 100vw, 480px"
                />
              }
            />
          ))}
        </div>
      </Section>

      {/* 3. ID verification */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SplitFeature
          mediaPosition="left"
          eyebrow="ID verification"
          title="Real people on both sides."
          body={`Everyone on ${project.name} is ID-checked before they can apply. Talent submit Aadhaar or PAN with a selfie, and companies submit business proof. Verification documents are stored privately and only our verification team can see them.`}
          media={
            <div className="space-y-5 rounded-[24px] border border-border bg-card p-8">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-surface-raised text-accent">
                <IdCard className="h-6 w-6" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold text-foreground">
                  Private by design
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Verification documents never appear on public profiles or in
                  search results. Only our verification reviewers access them.
                </p>
              </div>
            </div>
          }
        />
      </Section>

      {/* 4. Disclosures */}
      <Section className="border-t border-border/60">
        <SectionHeader title="Clear disclosures before you say yes." />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <FeatureCard
            icon={<FileCheck2 className="h-5 w-5" />}
            title="Casting call disclosures"
            body="Scene requirements and content disclosures appear before you apply, so you can decide with full information."
          />
          <FeatureCard
            icon={<Megaphone className="h-5 w-5" />}
            title="#ad on every collab"
            body="Brand Collabs show the ASCI #ad disclosure, and talent accept it when applying."
          />
        </div>
      </Section>

      {/* 5. Report and block */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SplitFeature
          title="See something wrong? Two taps."
          body="Block anyone at any time. They won't be able to contact you again."
          media={<ProductScreen id="UI-SAF-01" />}
        >
          <StepTimeline steps={reportSteps} />
        </SplitFeature>
      </Section>

      {/* 6. What we will never do */}
      <Section className="border-t border-border/60">
        <div className="rounded-[24px] border border-border bg-card p-8 md:p-12">
          <SectionHeader
            title={`What ${project.name} will never do.`}
            className="mb-8 md:mb-10"
          />
          <ul className="space-y-4">
            {neverDo.map((line) => (
              <li
                key={line}
                className="flex items-start gap-3.5 text-base font-medium text-foreground md:text-lg"
              >
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* 7. Safety tips for talent */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader
          eyebrow="Practical checklist"
          title="Safety tips for talent."
        />
        <SafetyTipsAccordion tips={safetyTips} />
      </Section>

      {/* 8. Safety FAQ */}
      <FAQSection
        faqs={safetyFaqs}
        eyebrow="Safety FAQ"
        title="Safety questions, answered."
        className="border-t border-border/60"
      />

      {/* 9. Contact the safety team */}
      <Section className="border-t border-border/60">
        <div className="rounded-[24px] border border-border bg-card p-8 md:p-10">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-accent-text">
                <ShieldAlert className="h-4 w-4" />
                <span>Safety team</span>
              </div>
              <p className="max-w-2xl text-base leading-relaxed text-foreground">
                Need to report something urgent? Email{" "}
                <a
                  href={`mailto:${project.supportEmail}?subject=Safety`}
                  className="font-semibold text-accent-text underline underline-offset-4"
                >
                  {project.supportEmail}
                </a>{" "}
                with &ldquo;Safety&rdquo; in the subject, or report it from the
                app.
              </p>
              <p className="text-sm font-semibold text-muted-foreground">
                If someone is in immediate danger, call 112.
              </p>
            </div>
            <a
              href={`mailto:${project.supportEmail}?subject=Safety`}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-7 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
            >
              <Mail className="h-4 w-4" />
              Email safety team
            </a>
          </div>
        </div>
      </Section>

      <CtaBand variant="default" />
    </>
  );
}
