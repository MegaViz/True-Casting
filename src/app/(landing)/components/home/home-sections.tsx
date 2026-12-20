"use client";

/**
 * Home Sections (/) — editorial casting-room architecture:
 * - S2: WhatIsTrueCastingSection (statement lit word by word on scroll + offset manifesto cards)
 * - S3: AudienceSplitSection ("From brief to booked." crimson interactive shortlist desk)
 * - S5: TalentShowcaseSection (drifting portrait collage + application status track)
 * - S8: PricingSummarySection ("Post free. Pay to talk." live API pricing ledger)
 * - S11: ClosingSplitCta (50/50 hiring/talent band; the hovered half widens)
 * Motion: data-reveal / data-enter attributes and tc-* classes in landing.css.
 */
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  DisplayHeading,
  Eyebrow,
  PrimaryLink,
  SampleTag,
  Section,
  StoreBadges,
} from "@/app/(landing)/components/marketing-kit";
import { ScrubText } from "@/app/(landing)/components/motion";
import { RevealWords } from "@/app/(landing)/components/scroll-reveal";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
} from "@/components/ui/icons";
import type { PricingCatalog } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/* ── S2. "Built against the bad parts." + AEO "What is True Casting?" ────── */

const MANIFESTO_PILLARS = [
  {
    index: "01",
    title: "No pay-to-apply, ever.",
    body: "Talent should spend time on their craft—not on access fees. Every application is 100% free.",
  },
  {
    index: "02",
    title: "Verified companies & talent.",
    body: "Every company submits business proof and every talent completes ID verification before posting or applying.",
  },
  {
    index: "03",
    title: "Contact-masked chat.",
    body: "No phone-number harvesting. Phone numbers, emails and handles stay hidden until you're selected.",
  },
  {
    index: "04",
    title: "Real producers. Real sets.",
    body: "Production credentials, scene disclosures up front and human-reviewed briefs shut the door on casting scams.",
  },
] as const;

const AT_A_GLANCE = [
  { term: "For talent", detail: "Free to join & apply" },
  { term: "For companies", detail: "Post & review free" },
  { term: "Privacy", detail: "Hidden until selected" },
] as const;

export function WhatIsTrueCastingSection() {
  return (
    <Section wide className="border-b border-border/60">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="lg:col-span-4">
          <Eyebrow className="mb-5">The difference</Eyebrow>
          <DisplayHeading as="h2" size="md">
            Built against{" "}
            <span className="text-accent-text">the bad parts.</span>
          </DisplayHeading>
        </div>

        <div className="lg:col-span-8">
          <ScrubText
            text="True Casting is a free app for finding casting calls and brand collaborations in Hyderabad. The industry has enough gatekeepers, fake numbers and suspicious DMs—we designed those out."
            className="font-display text-[clamp(1.75rem,2.5vw+0.75rem,3.25rem)] font-semibold leading-[1.14] tracking-[-0.03em] text-foreground text-pretty"
          />

          <dl
            data-reveal="stagger"
            className="mt-14 grid grid-cols-1 gap-6 border-t border-border pt-8 sm:grid-cols-3"
          >
            {AT_A_GLANCE.map((item) => (
              <div key={item.term}>
                <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  {item.term}
                </dt>
                <dd className="mt-2 font-display text-xl font-bold tracking-[-0.02em] text-foreground">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mt-20 grid grid-cols-1 gap-5 sm:grid-cols-2 md:mt-28 lg:gap-6">
        {MANIFESTO_PILLARS.map((item, idx) => (
          <div
            key={item.index}
            data-reveal="up"
            style={delay((idx % 2) * 120)}
            className={cn(
              "group flex min-h-[280px] flex-col justify-between rounded-[12px] border border-border bg-card p-8 hover:border-[#0B0910] hover:bg-[#0B0910] hover:text-[#F7F3EF] md:min-h-[340px] md:p-10",
              idx % 2 === 1 && "sm:mt-20",
            )}
          >
            <span className="font-display text-[clamp(4rem,6vw,6rem)] font-bold leading-none tracking-[-0.05em] text-accent-text tabular-nums transition-colors duration-300 group-hover:text-(--spotlight)">
              {item.index}
            </span>
            <div className="mt-10">
              <h3 className="font-display text-2xl font-bold tracking-[-0.025em] md:text-[28px]">
                {item.title}
              </h3>
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground transition-colors duration-300 group-hover:text-[#F7F3EF]/70 md:text-base">
                {item.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ── S3. "From brief to booked." — Crimson Company Stage + Shortlist Desk ── */

type CompanyDeskTab = "brands" | "producers";

interface SampleApplicant {
  initials: string;
  name: string;
  meta: string;
  defaultShortlisted: boolean;
}

const DESK_DATA: Record<
  CompanyDeskTab,
  {
    code: string;
    kindLabel: string;
    title: string;
    summary: string;
    ctaLabel: string;
    ctaHref: "/auth/signup" | "/companies";
    applicants: readonly SampleApplicant[];
  }
> = {
  brands: {
    code: "BRIEF #024",
    kindLabel: "CAMPAIGN",
    title: "Monsoon skin story",
    summary:
      "Publish a creator brief, review verified portfolios and quotes side by side, and move from shortlist to chat without agency overhead.",
    ctaLabel: "Post a brand brief free",
    ctaHref: "/auth/signup",
    applicants: [
      {
        initials: "AK",
        name: "Ananya K.",
        meta: "1 reel + 2 stories · Hyderabad",
        defaultShortlisted: true,
      },
      {
        initials: "RV",
        name: "Rishi Varma",
        meta: "Telugu · Lifestyle & Tech",
        defaultShortlisted: false,
      },
      {
        initials: "SM",
        name: "Sana Mirza",
        meta: "Skincare · Sample reels attached",
        defaultShortlisted: true,
      },
    ],
  },
  producers: {
    code: "CASTING #018",
    kindLabel: "CASTING CALL",
    title: "Lead role · Telugu web series",
    summary:
      "Post your casting breakdown, watch self-tape auditions side by side for free, shortlist your cast and unlock chat only with finalists.",
    ctaLabel: "Post a casting call free",
    ctaHref: "/companies",
    applicants: [
      {
        initials: "KR",
        name: "Kavya Reddy",
        meta: "Age 24 · Native Telugu · Audition video",
        defaultShortlisted: true,
      },
      {
        initials: "MV",
        name: "Meghana Varma",
        meta: "Telugu, Hindi · Showreel attached",
        defaultShortlisted: false,
      },
      {
        initials: "AD",
        name: "Arjun Dev",
        meta: "5'11\" · Drama & Action · Hyderabad",
        defaultShortlisted: false,
      },
    ],
  },
};

const COMPANY_FLOW_STEPS = [
  { num: "01", title: "Post free", note: "₹0 · Reviewed before live" },
  { num: "02", title: "Get applications", note: "Profiles, reels & pitches" },
  { num: "03", title: "Shortlist", note: "Compare & save finalists" },
  { num: "04", title: "Unlock chat", note: "1 credit · Refunded if no reply" },
  { num: "05", title: "Select", note: "Agree terms & reveal contact" },
] as const;

export function AudienceSplitSection() {
  const [tab, setTab] = useState<CompanyDeskTab>("brands");
  const [shortlisted, setShortlisted] = useState<Record<string, boolean>>({
    "Ananya K.": true,
    "Sana Mirza": true,
    "Kavya Reddy": true,
  });

  const activeDesk = DESK_DATA[tab];

  const toggleShortlist = (name: string) => {
    setShortlisted((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  return (
    <section className="relative overflow-hidden bg-accent text-white dark:bg-[#A6172C]">
      <div aria-hidden className="tc-grain-layer opacity-20" />

      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-6 py-20 sm:px-8 md:py-28 lg:px-12">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left: Switcher + Copy */}
          <div className="lg:col-span-5">
            <p className="inline-flex items-center gap-2.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-white/90">
              <span aria-hidden className="h-px w-4 bg-white/75" />
              <span>For companies</span>
            </p>

            <h2 className="mt-5 font-display text-[clamp(2.6rem,4.4vw+0.75rem,5rem)] font-bold leading-[0.96] tracking-[-0.04em] text-white">
              <RevealWords>
                <>
                  From brief{" "}
                  <span className="text-(--spotlight)">to booked.</span>
                </>
              </RevealWords>
            </h2>

            <div
              role="tablist"
              aria-label="Company workflow perspective"
              className="mt-7 inline-grid grid-cols-2 border border-white/35 bg-black/15 p-1"
            >
              {(
                [
                  { id: "brands", label: "Brands" },
                  { id: "producers", label: "Producers" },
                ] as const
              ).map((option) => {
                const active = tab === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(option.id)}
                    className={cn(
                      "px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                      active
                        ? "bg-[#0B0910] text-white"
                        : "text-white/85 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <p
              key={tab}
              data-enter
              className="mt-6 max-w-md text-base leading-relaxed text-white/95 md:text-lg"
            >
              {activeDesk.summary}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={activeDesk.ctaHref}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0B0910] px-6 text-sm font-semibold text-white shadow-lg transition-transform hover:-translate-y-0.5 hover:bg-[#1A1525]"
              >
                <span>{activeDesk.ctaLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/companies"
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-white/40 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/15"
              >
                <span>For companies</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Right: Interactive Sample "TRUE / DESK" Card */}
          <div className="lg:col-span-7">
            <div data-reveal="scale">
              <div className="relative mx-auto max-w-2xl">
                <div className="rotate-0 rounded-[12px] border border-[#0B0910] overflow-hidden bg-white text-[#16121C] shadow-[10px_12px_0_0_rgba(11,9,16,0.92)] transition-transform duration-300 md:-rotate-1 hover:rotate-0">
                  {/* Desk Window Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0910] px-5 py-3 text-white">
                    <span className="font-mono text-[11px] font-semibold tracking-[0.08em] text-white/85">
                      TRUE / DESK
                    </span>
                    <div className="flex items-center gap-2.5">
                      <SampleTag className="border-white/25 bg-white/10 text-white" />
                      <span className="font-mono text-[11px] text-white/80">
                        {activeDesk.code}
                      </span>
                    </div>
                  </div>

                  {/* Requirement Header */}
                  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5DFD6] px-5 py-5 sm:px-6">
                    <div>
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#6F6878]">
                        {activeDesk.kindLabel}
                      </p>
                      <h3
                        key={tab}
                        data-enter
                        className="mt-1 font-display text-2xl font-bold tracking-tight text-[#16121C]"
                      >
                        {activeDesk.title}
                      </h3>
                    </div>
                    <span className="rounded-full border border-[#D7263D]/30 bg-[#D7263D]/10 px-3 py-1 font-mono text-[11px] font-semibold text-[#B81B31]">
                      Interactive preview
                    </span>
                  </div>

                  {/* Applicant Rows */}
                  <div className="divide-y divide-[#E5DFD6]">
                    {activeDesk.applicants.map((person, idx) => {
                      const isShortlisted = Boolean(shortlisted[person.name]);
                      return (
                        <div
                          key={person.name}
                          data-enter
                          style={delay(idx * 90)}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
                        >
                          <div className="flex items-center gap-3.5">
                            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D7263D] font-mono text-xs font-bold text-white">
                              {person.initials}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-[#16121C]">
                                {person.name}
                              </p>
                              <p className="text-xs text-[#6F6878]">
                                {person.meta}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleShortlist(person.name)}
                            aria-pressed={isShortlisted}
                            className={cn(
                              "inline-flex items-center gap-1.5 border px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D7263D]",
                              isShortlisted
                                ? "border-[#0B0910] bg-[#0B0910] text-white"
                                : "border-[#16121C]/30 bg-transparent text-[#16121C] hover:border-[#0B0910] hover:bg-[#F7F3EE]",
                            )}
                          >
                            {isShortlisted ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Shortlisted</span>
                              </>
                            ) : (
                              <span>Shortlist</span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="mt-3 text-right font-mono text-[11px] uppercase tracking-[0.07em] text-white/85">
                  Click any row to test shortlisting · Sample workspace
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom 5-step process strip */}
        <div aria-hidden className="mt-16 h-px bg-white/20">
          <div className="tc-grow h-full w-full bg-white" />
        </div>
        <div
          data-reveal="stagger"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
        >
          {COMPANY_FLOW_STEPS.map((step, idx) => (
            <div
              key={step.num}
              className={cn(
                "flex flex-col justify-between py-5 pr-4",
                idx > 0 &&
                  "border-t border-white/20 lg:border-l lg:border-t-0 lg:pl-5",
              )}
            >
              <span className="font-mono text-[11px] font-semibold text-white/80 tabular-nums">
                {step.num}
              </span>
              <div className="mt-5">
                <p className="font-display text-xl font-bold tracking-[-0.02em] text-white md:text-2xl">
                  {step.title}
                </p>
                <p className="mt-0.5 text-xs font-medium text-white/85">
                  {step.note}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── S5. "You are more than one thing." — Talent Showcase & Status Track ── */

const APPLICATION_STAGES = [
  {
    key: "Applied",
    detail:
      "Your Creator or Casting profile attaches automatically with your quote and pitch.",
  },
  {
    key: "Shortlisted",
    detail:
      "You get notified the moment a verified team saves you to their shortlist.",
  },
  {
    key: "Selected",
    detail:
      "Agree terms in chat first—your phone number is revealed only when selected.",
  },
] as const;

const COLLAGE = [
  {
    src: "/images/landing/home/01-hero-talent.webp",
    alt: "Actress rehearsing script lines in a film studio",
    frameClass: "col-span-7 row-span-2 aspect-[4/5] tc-vf text-white",
    speed: "0.4",
    sizes: "(max-width: 1024px) 60vw, 360px",
  },
  {
    src: "/images/landing/categories/03-model.webp",
    alt: "Model posing in a silk saree on a studio cyclorama",
    frameClass: "col-span-5 aspect-[3/4] mt-16",
    speed: "-0.9",
    sizes: "(max-width: 1024px) 40vw, 260px",
  },
  {
    src: "/images/landing/categories/01-influencer.webp",
    alt: "Creator filming a skincare reel with a ring light",
    frameClass: "col-span-5 aspect-square",
    speed: "1.3",
    sizes: "(max-width: 1024px) 40vw, 260px",
  },
] as const;

export function TalentShowcaseSection() {
  const [activeStage, setActiveStage] = useState(0);
  const currentStage = APPLICATION_STAGES[activeStage] ?? APPLICATION_STAGES[0];

  return (
    <Section velvet wide>
      <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-12 lg:gap-12">
        {/* Left: drifting portrait collage */}
        <div className="relative lg:col-span-6">
          <div className="mb-8 flex items-center gap-4 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#F7F3EF]/75">
            <span className="inline-flex h-5 w-8 items-center justify-center rounded-full border border-[#FF5C70] text-[10px] text-[#FF5C70]">
              01
            </span>
            <span>One profile · Two careers</span>
          </div>

          <div className="relative mx-auto grid max-w-[560px] grid-cols-12 items-start gap-4">
            {COLLAGE.map((photo, i) => (
              <div
                key={photo.src}
                className={cn("tc-drift", photo.frameClass)}
                style={{ "--speed": photo.speed } as CSSProperties}
              >
                <div
                  data-reveal="clip"
                  style={delay(i * 160)}
                  className="tc-parallax relative h-full w-full overflow-hidden rounded-[6px] bg-[#16121C]"
                >
                  <Image
                    src={photo.src}
                    alt={photo.alt}
                    fill
                    sizes={photo.sizes}
                    className="object-cover object-top"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: ivory editorial card */}
        <div className="lg:col-span-6">
          <div
            data-reveal="up"
            className="rounded-[16px] border border-border bg-card p-8 text-foreground md:p-12"
          >
            <Eyebrow className="mb-5">For talent</Eyebrow>
            <DisplayHeading as="h2" size="md">
              You are more than{" "}
              <span className="text-accent-text">one thing.</span>
            </DisplayHeading>
            <p className="mt-6 text-base leading-[1.65] text-muted-foreground md:text-lg">
              Build one verified profile with a Creator tab and a Casting tab.
              Add reels, headshots, languages and skills—then apply to both
              sides of your career.
            </p>

            {/* Application status track */}
            <div className="mt-10 border-t border-border pt-8">
              <div className="relative">
                <div
                  aria-hidden
                  className="absolute left-4 right-4 top-4 h-px bg-border"
                >
                  <div
                    className="h-full origin-left bg-accent transition-[scale] duration-700 ease-out"
                    style={{
                      scale: `${activeStage / (APPLICATION_STAGES.length - 1)} 1`,
                    }}
                  />
                </div>
                <div
                  role="tablist"
                  aria-label="Application status tracking"
                  className="relative flex items-start justify-between"
                >
                  {APPLICATION_STAGES.map((stage, idx) => {
                    const isCurrent = idx === activeStage;
                    const isReached = idx <= activeStage;
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        onClick={() => setActiveStage(idx)}
                        className="group flex flex-col items-center gap-2.5 rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          className={cn(
                            "inline-flex h-8 w-8 items-center justify-center rounded-full border font-mono text-[11px] font-semibold transition-colors duration-300",
                            isReached
                              ? "border-accent bg-accent text-accent-ink"
                              : "border-border bg-card text-muted-foreground group-hover:border-border-strong",
                          )}
                        >
                          {isReached ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            idx + 1
                          )}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors",
                            isCurrent
                              ? "text-foreground"
                              : "text-muted-foreground",
                          )}
                        >
                          {stage.key}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <p
                key={activeStage}
                data-enter
                className="mt-6 min-h-[3em] text-sm leading-relaxed text-muted-foreground"
              >
                {currentStage.detail}
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-5">
              <PrimaryLink href="/auth/signup">
                Join 100% free
                <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
              <Link
                href="/talent"
                className="tc-btn inline-flex items-center gap-1.5 text-sm font-semibold text-accent-text hover:text-accent"
              >
                <span className="tc-link">Explore talent features</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ── S8. "Post free. Pay to talk." — Live API Pricing Ledger ────────────── */

export function PricingSummarySection({
  pricing,
}: {
  pricing: PricingCatalog | null;
}) {
  const unlockCost = pricing?.unlockCost;
  const refundHours = pricing?.refundWindowHours;
  const signupCredits = pricing?.signupFreeCredits;

  const unlockLabel =
    typeof unlockCost === "number"
      ? `${unlockCost} ${unlockCost === 1 ? "credit" : "credits"} / talent`
      : "1 credit / talent";

  const refundNote =
    typeof refundHours === "number"
      ? `Opens chat for that listing · Refunded automatically if no reply in ${refundHours} hours`
      : "Opens chat for that listing · Refunded automatically if there is no reply";

  const verificationBadge =
    typeof signupCredits === "number"
      ? `${signupCredits} free credits on verification`
      : "Free credits when verified";

  const rows = [
    {
      label: "Talent",
      detail: <>Join, build one dual profile, apply &amp; track status</>,
      price: "₹0 · Always free",
    },
    {
      label: "Post & review",
      detail: <>Publish listings, watch auditions &amp; shortlist candidates</>,
      price: "₹0 · Unlimited",
    },
    { label: "Chat unlock", detail: refundNote, price: unlockLabel },
  ] as const;

  return (
    <Section wide className="border-t border-border/60">
      <div className="grid grid-cols-1 gap-14 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-32">
            <Eyebrow className="mb-5">For companies &amp; talent</Eyebrow>
            <DisplayHeading as="h2" size="md">
              Post free. <span className="text-accent-text">Pay to talk.</span>
            </DisplayHeading>
            <p
              data-reveal="up"
              style={delay(200)}
              className="mt-6 max-w-md text-base leading-[1.65] text-muted-foreground md:text-lg"
            >
              Posting and receiving applications is always free. Unlock contact
              only when you find someone worth speaking to.
            </p>

            <div data-reveal="up" style={delay(320)} className="mt-8">
              <span className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 font-mono text-xs font-semibold uppercase tracking-[0.06em] text-accent-ink">
                <BadgeCheck className="h-4 w-4 shrink-0" />
                <span>{verificationBadge}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div
            data-reveal="stagger"
            className="divide-y divide-border border-y border-border"
          >
            {rows.map((row) => (
              <div
                key={row.label}
                className="group grid grid-cols-1 gap-4 py-8 sm:grid-cols-[1fr_auto] sm:items-end md:py-10"
              >
                <div className="max-w-md">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-accent-text">
                    {row.label}
                  </p>
                  <p className="mt-2 text-base font-medium text-foreground">
                    {row.detail}
                  </p>
                </div>
                <span className="font-display text-[clamp(1.75rem,2.4vw+0.5rem,2.75rem)] font-bold leading-none tracking-[-0.035em] text-foreground transition-colors duration-300 group-hover:text-accent-text sm:text-right">
                  {row.price}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              We take zero commission from talent pay.
            </p>
            <Link
              href="/pricing"
              className="group inline-flex items-center gap-2 text-sm font-semibold text-accent-text hover:text-accent"
            >
              <span className="tc-link">See pricing &amp; credit rules</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ── S11. "Your next take starts here." — 50/50 Closing Split CTA ───────── */

function ClosingHalf({
  href,
  tone,
  mediaId,
  kicker,
  note,
  action,
}: {
  href: "/companies" | "/auth/signup";
  tone: "red" | "velvet";
  mediaId: "IMG-CC-01" | "IMG-HOME-02";
  kicker: string;
  note: string;
  action: string;
}) {
  const red = tone === "red";
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex min-h-[220px] flex-col justify-between overflow-hidden p-8 transition-[flex-grow] duration-700 ease-out sm:p-12 md:min-h-[640px] md:grow md:hover:grow-[1.6] md:focus-visible:grow-[1.6]",
        red ? "bg-accent text-white" : "bg-[#0B0910] text-[#F7F3EF]",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <LandingMedia
          id={mediaId}
          variant="backdrop"
          sizes="(max-width: 768px) 100vw, 60vw"
          imageClassName={cn(
            "transition-[scale,opacity] duration-1000 ease-out group-hover:scale-105",
            red
              ? "opacity-25 mix-blend-multiply group-hover:opacity-35"
              : "opacity-35 group-hover:opacity-50",
          )}
        />
        <div
          className={cn(
            "absolute inset-0",
            red
              ? "bg-gradient-to-t from-black/45 via-transparent to-black/15"
              : "bg-gradient-to-t from-[#0B0910]/90 via-[#0B0910]/45 to-[#0B0910]/70",
          )}
        />
      </div>

      <div className="relative z-10 flex items-center justify-between font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-white/85">
        <span>{kicker}</span>
        <span>{note}</span>
      </div>

      <div className="relative z-10 mt-auto flex items-end justify-between pt-16 md:pt-24">
        <span className="font-display text-2xl font-bold tracking-[-0.03em] text-white md:text-3xl">
          {action}
        </span>
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/40 transition-[background-color,color,rotate] duration-500 group-hover:rotate-45 group-hover:bg-white group-hover:text-[#0B0910]">
          <ArrowUpRight className="h-5 w-5" />
        </span>
      </div>
    </Link>
  );
}

export function ClosingSplitCta() {
  return (
    <section className="tc-widen relative overflow-hidden border-t border-white/10 bg-[#0B0910]">
      {/* Mobile-only headline band so text never collides with stacked cards */}
      <div className="border-b border-white/10 bg-[#0B0910] px-6 py-14 text-center md:hidden">
        <h2 className="mx-auto max-w-sm font-display text-[2.6rem] font-bold leading-[0.98] tracking-[-0.04em] text-white">
          <RevealWords>
            <>
              Your next <span className="text-(--spotlight)">take</span> starts
              here.
            </>
          </RevealWords>
        </h2>
        <div className="mt-6 flex justify-center">
          <StoreBadges onDark />
        </div>
      </div>

      <div className="flex flex-col md:flex-row">
        <ClosingHalf
          href="/companies"
          tone="red"
          mediaId="IMG-CC-01"
          kicker="For companies"
          note="Post & review free"
          action="I'm hiring talent"
        />
        <ClosingHalf
          href="/auth/signup"
          tone="velvet"
          mediaId="IMG-HOME-02"
          kicker="For talent"
          note="100% free forever"
          action="I'm talent"
        />
      </div>

      {/* Desktop centered straddling headline */}
      <div className="pointer-events-none absolute inset-0 z-20 hidden flex-col items-center justify-center px-6 text-center md:flex">
        <h2 className="max-w-3xl font-display text-[clamp(3rem,5.6vw+0.5rem,6.5rem)] font-bold leading-[0.94] tracking-[-0.045em] text-white">
          <RevealWords>
            <>
              Your next <span className="text-(--spotlight)">take</span> starts
              here.
            </>
          </RevealWords>
        </h2>
        <div
          data-reveal="up"
          style={delay(500)}
          className="pointer-events-auto mt-8"
        >
          <StoreBadges onDark />
        </div>
      </div>
    </section>
  );
}
