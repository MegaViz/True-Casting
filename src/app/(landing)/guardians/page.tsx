/**
 * Parents & Guardians page (/guardians, §10.2):
 * Guardian-owned minor accounts, 5-step approval workflow, 4 core protections,
 * IMG-GRD-02 film-set band, Minors FAQ, and guardian contact card.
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
  StepTimeline,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { getFaqsByCategories } from "@/app/(landing)/content/faq-data";
import {
  BadgeCheck,
  EyeOff,
  Mail,
  MessageSquareText,
  ShieldCheck,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Casting for Child Artists: A Guardian Guide",
  description:
    "Learn how parents and guardians manage accounts for child artists, including consent and verification, profile visibility, chats and on-set guardian notices.",
  canonical: "/guardians",
});

const minorFaqs = [
  ...getFaqsByCategories(["Minors"]),
  {
    question: "Will I know if a listing requires a guardian on set?",
    answer:
      "Yes. Every child role shows a notice that a guardian must be present on set.",
  },
];

const minorSteps = [
  {
    title: "Create guardian account",
    description: "You create the account as the parent or guardian.",
  },
  {
    title: "Add child's profile",
    description: "You add your child's details to the talent profile.",
  },
  {
    title: "Submit ID & consent",
    description:
      "You upload your ID, your child's ID, proof of relationship and your consent.",
  },
  {
    title: "Hidden during review",
    description:
      "Our team reviews it. Until it's approved, your child's profile stays hidden.",
  },
  {
    title: "Chats go to you",
    description:
      "Once approved, your child can apply, and every chat comes to you.",
  },
] as const;

const protections = [
  {
    icon: EyeOff,
    title: "Hidden until approved",
    body: "Your child's profile is invisible until guardian ID and consent are approved.",
  },
  {
    icon: BadgeCheck,
    title: "Hidden from unverified companies",
    body: "Only verified companies can see child profiles.",
  },
  {
    icon: MessageSquareText,
    title: "Chats go to you",
    body: "Companies talk to the guardian, never directly to the child.",
  },
  {
    icon: ShieldCheck,
    title: "On-set guardian notice",
    body: "Every child role shows a notice that a guardian must be present on set.",
  },
] as const;

export default function GuardiansPage() {
  return (
    <>
      <FAQSchema faqs={minorFaqs} />

      {/* 1. Hero */}
      <PageHero
        eyebrow="Parents & guardians"
        title="Casting for child artists, guided by you."
        lead={`Child artists can join ${project.name} only through a parent or guardian. You own the account, you approve what happens, and every conversation comes to you.`}
        primaryCta={{
          label: "Create a guardian account",
          href: "/auth/signup",
        }}
        media={
          <LandingMedia
            id="IMG-GRD-01"
            preload
            sizes="(max-width: 1024px) 100vw, 480px"
            className="mx-auto max-w-[440px]"
          />
        }
      >
        <Breadcrumbs
          items={[{ name: "Parents & Guardians", url: "/guardians" }]}
        />
      </PageHero>

      {/* 2. How it works for minors */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <SectionHeader
          eyebrow="How it works"
          title="How minor accounts work, step by step."
        />
        <StepTimeline steps={minorSteps} layout="horizontal" />
      </Section>

      {/* 3. Protections */}
      <Section className="border-t border-border/60">
        <SectionHeader
          eyebrow="Built-in safeguards"
          title="Four rules protecting every young artist."
        />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {protections.map((item) => (
            <FeatureCard
              key={item.title}
              icon={<item.icon className="h-5 w-5" />}
              title={item.title}
              body={item.body}
            />
          ))}
        </div>
      </Section>

      {/* 4. Image band */}
      <Section className="border-t border-border/60 py-14 md:py-20">
        <LandingMedia
          id="IMG-GRD-02"
          sizes="(max-width: 1200px) 100vw, 1200px"
        />
      </Section>

      {/* 5. Guardian FAQ */}
      <FAQSection
        faqs={minorFaqs}
        eyebrow="Guardian FAQ"
        title="Common questions from parents."
        className="border-t border-border/60 bg-surface-raised/35"
      />

      {/* 6. Contact */}
      <Section className="border-t border-border/60 py-14 md:py-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] border border-border bg-card p-8 md:flex-row md:items-center md:p-10">
          <p className="text-lg font-medium text-foreground">
            Questions before you sign up? Write to{" "}
            <a
              href={`mailto:${project.supportEmail}`}
              className="font-semibold text-accent-text underline underline-offset-4"
            >
              {project.supportEmail}
            </a>
            .
          </p>
          <a
            href={`mailto:${project.supportEmail}`}
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-border-strong bg-surface px-6 text-sm font-semibold text-foreground hover:bg-surface-2"
          >
            <Mail className="h-4 w-4" />
            Email support
          </a>
        </div>
      </Section>

      <CtaBand variant="talent" />
    </>
  );
}
