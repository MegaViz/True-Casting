/**
 * All Features page (/features, MARKETING_BLUEPRINT §0, §1.1, §3.3):
 * Hero, canonical AEO direct-answer block, sticky category sub-nav,
 * 9 grouped feature grids (Profiles, Opportunities, Applying, Auditions,
 * Negotiation, Chat, Safety, Company tools, Admin review), Features FAQ, CTA.
 */
import type { Metadata } from "next";
import { FAQSection } from "@/app/(landing)/components/faq-section";
import {
  CtaBand,
  FeatureCard,
  PageHero,
  Section,
  SectionHeader,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { FAQSchema } from "@/app/(landing)/components/seo/faq-schema";
import { featuresFaqs } from "@/app/(landing)/features/content/features-faq-data";
import {
  BadgeCheck,
  Bell,
  Coins,
  FileCheck2,
  Film,
  Flag,
  Globe,
  IdCard,
  Lock,
  Megaphone,
  MessageSquare,
  Receipt,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  Video,
} from "@/components/ui/icons";
import { features } from "@/config/features";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Casting and Brand Collaboration Features",
  description:
    "Explore features for casting calls and brand collaborations, from talent profiles and audition videos to shortlists, negotiation, verification and in-app chat.",
  canonical: "/features",
});

const groups = [
  {
    id: "profiles",
    label: "Profiles",
    items: [
      {
        icon: Users,
        title: "Multi-category profile",
        body: "Pick every role that fits across camera, creator and crew work.",
      },
      {
        icon: Megaphone,
        title: "Creator tab",
        body: "Platforms, social stats, niche, sample reels and your rate card.",
      },
      {
        icon: Film,
        title: "Casting tab",
        body: "Physical details, three photos, showreel, scene comfort and day rate.",
      },
      {
        icon: Sparkles,
        title: "Interest badges",
        body: "Shown on your profile and used to personalise your feed.",
      },
      {
        icon: Coins,
        title: "Suggested rates",
        body: "A data-informed starting point you can always adjust.",
      },
    ],
  },
  {
    id: "opportunities",
    label: "Opportunities",
    items: [
      {
        icon: Megaphone,
        title: "Brand Collabs",
        body: "Paid, barter, affiliate and reimbursement campaigns from verified brands.",
      },
      {
        icon: BadgeCheck,
        title: "Casting Calls",
        body: "Film, streaming show (OTT) and ad roles from verified companies.",
      },
      {
        icon: Search,
        title: "Search and filters",
        body: "Filter by pay type, city, language, role, age, gender and platform.",
      },
      {
        icon: FileCheck2,
        title: "Detail pages with disclosures",
        body: "Full scene, content and #ad disclosures visible before applying.",
      },
    ],
  },
  {
    id: "applying",
    label: "Applying",
    items: [
      {
        icon: UserCheck,
        title: "One-tap apply",
        body: "Your profile attaches automatically with no repetitive forms.",
      },
      {
        icon: MessageSquare,
        title: "Quote and pitch",
        body: "Send your rate and a short note explaining why you fit.",
      },
      {
        icon: Bell,
        title: "Application timeline",
        body: "Follow every step from Applied to Shortlisted, Selected or Declined.",
      },
    ],
  },
  {
    id: "auditions",
    label: "Auditions",
    items: [
      {
        icon: Video,
        title: "Audition video upload or record",
        body: "Record self-tapes or upload existing takes with retry support.",
      },
      {
        icon: Bell,
        title: "Upload and view tracking",
        body: "Track your audition take from Uploading to Uploaded, Submitted and Viewed.",
      },
    ],
  },
  {
    id: "negotiation",
    label: "Negotiation",
    items: [
      {
        icon: SlidersHorizontal,
        title: "Budget counter-offers",
        body: "Propose a preferred amount with a clear reason directly inside your application.",
      },
      {
        icon: FileCheck2,
        title: "Clear company response",
        body: "Companies accept or decline your counter-offer in one tap, with status visible to both sides.",
      },
    ],
  },
  {
    id: "chat",
    label: "Chat",
    items: [
      {
        icon: MessageSquare,
        title: "Company-started text chat",
        body: "No cold messages; companies open conversations around a specific opportunity.",
      },
      {
        icon: Lock,
        title: "Contact masking",
        body: "Phone numbers, emails, handles and links stay hidden until you're selected.",
      },
      {
        icon: FileCheck2,
        title: "Agreed-terms card",
        body: "Log amount, deliverables and dates inside the chat thread.",
      },
    ],
  },
  {
    id: "safety",
    label: "Safety",
    items: [
      {
        icon: BadgeCheck,
        title: "Company verification",
        body: "Every company is verified with work email and business proof before posting anything.",
      },
      {
        icon: IdCard,
        title: "Talent ID check",
        body: "Everyone on True Casting is ID-checked (Aadhaar or PAN plus selfie) before they can apply.",
      },
      {
        icon: Users,
        title: "Guardian-run minor accounts",
        body: "Child artists stay hidden until guardian ID and consent are approved, and all chats go to the guardian.",
      },
      {
        icon: Flag,
        title: "Abusive-message flagging",
        body: "Abusive chat messages are auto-flagged with context for safety moderators.",
      },
      {
        icon: ShieldCheck,
        title: "Report and block",
        body: "Two-tap reporting and blocking on profiles, opportunities and chats.",
      },
    ],
  },
  {
    id: "company-tools",
    label: "Company tools",
    items: [
      {
        icon: SlidersHorizontal,
        title: "Three-step posting",
        body: "Basics, requirements, and budget with disclosures.",
      },
      {
        icon: Users,
        title: "Applicant management",
        body: "Filter applicants, watch auditions and track counts per status for free.",
      },
      {
        icon: Search,
        title: "Talent search and shortlists",
        body: "Search visible profiles and save candidates to project shortlists.",
      },
      {
        icon: Coins,
        title: "Credits and 72-hour refund",
        body: "One credit starts a chat for one post, refunded automatically if there is no reply in 72 hours.",
      },
      {
        icon: Receipt,
        title: "Wallet and GST invoices",
        body: "Track credit balance, refunds and GST invoices in your wallet.",
      },
    ],
  },
  {
    id: "admin-review",
    label: "Admin review",
    items: [
      {
        icon: ShieldCheck,
        title: "Human review before listings go live",
        body: "Every opportunity is checked by a person before talent see it.",
      },
      {
        icon: Globe,
        title: "In English today",
        body: "Available in English; Telugu and Hindi support are coming soon.",
      },
    ],
  },
] as const;

export default function FeaturesPage() {
  return (
    <>
      <FAQSchema faqs={featuresFaqs} />

      {/* 1. Hero */}
      <PageHero
        align="center"
        eyebrow="Features"
        title="Features for casting and brand collaborations."
        lead={`Every feature on ${project.name}, built for talent and the companies hiring them.`}
      >
        <div className="flex justify-center">
          <Breadcrumbs items={[{ name: "Features", url: "/features" }]} />
        </div>
      </PageHero>

      {/* 2. Direct-answer AEO block */}
      <section className="pb-14">
        <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-3xl rounded-[24px] border border-border bg-card p-8">
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              What is {project.name}?
            </h2>
            <p className="mt-3 text-base leading-[1.6] text-muted-foreground">
              {project.description} Available in English today; Telugu and Hindi
              are coming soon.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Sticky sub-nav */}
      <nav
        aria-label="Feature categories"
        className="sticky top-16 z-30 border-y border-border bg-background/90 backdrop-blur-md md:top-[72px]"
      >
        <div className="mx-auto flex w-full max-w-[1200px] items-center gap-2 overflow-x-auto px-6 py-3 scrollbar-hide sm:px-8 lg:px-12">
          {groups.map((group) => (
            <a
              key={group.id}
              href={`#${group.id}`}
              className="shrink-0 rounded-full border border-border bg-surface-raised px-4 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:text-accent-text"
            >
              {group.label}
            </a>
          ))}
        </div>
      </nav>

      {/* 4. Feature groups */}
      {groups.map((group, idx) => (
        <Section
          key={group.id}
          id={group.id}
          className={
            idx % 2 === 1
              ? "scroll-mt-36 border-t border-border/60 bg-surface-raised/35"
              : "scroll-mt-36 border-t border-border/60"
          }
        >
          <SectionHeader eyebrow={group.label} title={group.label} />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => (
              <FeatureCard
                key={item.title}
                icon={<item.icon className="h-5 w-5" />}
                title={item.title}
                body={item.body}
              />
            ))}
          </div>
        </Section>
      ))}

      {/* 5. Coming later (gated per §14 #8) */}
      {features.publicRoadmap ? (
        <Section className="border-t border-border/60 py-14 md:py-20">
          <div className="rounded-[24px] border border-border bg-surface-raised/60 p-8">
            <h2 className="font-display text-2xl font-bold text-foreground">
              Coming later
            </h2>
            <p className="mt-2 max-w-2xl text-base text-muted-foreground">
              Telugu and Hindi translations, mobile apps, and more cities are in
              development.
            </p>
          </div>
        </Section>
      ) : null}

      {/* 6. Features FAQ */}
      <FAQSection
        faqs={featuresFaqs}
        eyebrow="Features FAQ"
        title="Features, answered directly."
        className="border-t border-border/60"
      />

      {/* 7. Final CTA */}
      <CtaBand variant="default" />
    </>
  );
}
