"use client";

/**
 * For Companies Hero (/companies):
 * Full-bleed Velvet Night casting-room stage anchored by IMG-COM-01 photography,
 * paired with an interactive Casting Desk console (filterable applicant statuses,
 * inline audition take preview, credit chat unlock preview, and Web/Mobile switch).
 */
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  DisplayHeading,
  Eyebrow,
  Lead,
  PrimaryLink,
  SampleTag,
  SecondaryLink,
  type StatusKind,
  StatusPill,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Coins,
  Film,
  Lock,
  MessageSquareText,
  Monitor,
  Play,
  Smartphone,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

type ApplicantFilter = "all" | "shortlisted" | "selected";
type PreviewViewport = "desktop" | "mobile";

interface SampleApplicant {
  id: string;
  name: string;
  cityAndLook: string;
  proof: string;
  takeDuration: string;
  takeLabel: string;
  pitch: string;
  status: Extract<StatusKind, "Shortlisted" | "Applied" | "Selected">;
  filterGroup: "shortlisted" | "selected" | "applied";
}

const SAMPLE_APPLICANTS: readonly SampleApplicant[] = [
  {
    id: "kavya",
    name: "Kavya Reddy",
    cityAndLook: "Hyderabad · Telugu · 5'5\"",
    proof: "Day rate quote included",
    takeDuration: "0:48",
    takeLabel: "Scene_02_SelfTape.mp4",
    pitch:
      "Trained in theatre, fluent in Telangana Telugu, available all shoot dates.",
    status: "Shortlisted",
    filterGroup: "shortlisted",
  },
  {
    id: "meghana",
    name: "Meghana Varma",
    cityAndLook: "Hyderabad · Telugu, Hindi",
    proof: "Audition attached · Pitch",
    takeDuration: "0:36",
    takeLabel: "Monologue_Take_01.mp4",
    pitch:
      "Two OTT supporting credits; showreel and look-test photos attached.",
    status: "Applied",
    filterGroup: "applied",
  },
  {
    id: "divya",
    name: "Divya N.",
    cityAndLook: "Hyderabad · Telugu, English",
    proof: "Pitch + 2 reels",
    takeDuration: "0:52",
    takeLabel: "Dialogue_Test_Hyd.mp4",
    pitch:
      "Commercial and web-series lead experience with studio dubbing background.",
    status: "Shortlisted",
    filterGroup: "shortlisted",
  },
  {
    id: "rhea",
    name: "Rhea Kapoor",
    cityAndLook: "Hyderabad · Telugu, Hindi, English",
    proof: "Agreed terms in chat",
    takeDuration: "0:44",
    takeLabel: "Lead_Audition_Final.mp4",
    pitch:
      "Selected for 6-episode schedule; dates and day rate confirmed in writing.",
    status: "Selected",
    filterGroup: "selected",
  },
];

const FILTER_TABS: readonly {
  id: ApplicantFilter;
  label: string;
  count: number;
}[] = [
  { id: "all", label: "All", count: 18 },
  { id: "shortlisted", label: "Shortlisted", count: 5 },
  { id: "selected", label: "Selected", count: 1 },
];

const HERO_NOTES = [
  "Free to post",
  "Free to view profiles",
  "Pay one credit only to chat",
] as const;

function ApplicantRow({
  applicant,
  isTakeOpen,
  isChatOpen,
  creditLabel,
  refundText,
  onToggleTake,
  onToggleChat,
}: {
  applicant: SampleApplicant;
  isTakeOpen: boolean;
  isChatOpen: boolean;
  creditLabel: string;
  refundText: string;
  onToggleTake: () => void;
  onToggleChat: () => void;
}) {
  return (
    <div className="p-3.5 transition-colors hover:bg-white/[0.02] sm:px-4 sm:py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">
              {applicant.name}
            </span>
            <StatusPill status={applicant.status} />
          </div>
          <p className="text-xs text-[#F7F3EF]/70">
            {applicant.cityAndLook} · {applicant.proof}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleTake}
            aria-expanded={isTakeOpen}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              isTakeOpen
                ? "border-(--spotlight)/60 bg-(--spotlight)/15 text-(--spotlight-dark)"
                : "border-white/15 bg-[#0B0910]/80 text-[#F7F3EF] hover:border-white/30",
            )}
          >
            <Play className="h-3 w-3 shrink-0" />
            <span>{isTakeOpen ? "Hide take" : "Watch take"}</span>
          </button>

          {applicant.status === "Selected" ? (
            <Link
              href="/auth/signup"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25"
            >
              <MessageSquareText className="h-3.5 w-3.5 shrink-0" />
              <span>Chat active</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={onToggleChat}
              aria-expanded={isChatOpen}
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
            >
              <span>Start chat · {creditLabel}</span>
            </button>
          )}
        </div>
      </div>

      {isTakeOpen ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0E0B14] px-3.5 py-2.5 text-xs">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 font-medium text-[#F7F3EF]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-(--spotlight)" />
              <span className="truncate font-mono text-xs">
                {applicant.takeLabel}
              </span>
              <span className="font-mono text-xs text-[#F7F3EF]/55">
                {applicant.takeDuration}
              </span>
            </div>
            <p className="text-xs text-[#F7F3EF]/70">{applicant.pitch}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#F7F3EF]/60">
            <Lock className="h-3 w-3" />
            <span>Phone masked</span>
          </span>
        </div>
      ) : null}

      {isChatOpen ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/35 bg-accent/10 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#F7F3EF]">
            <Coins className="h-3.5 w-3.5 shrink-0 text-(--spotlight)" />
            <span>
              Spend {creditLabel} to unlock text chat with{" "}
              <strong className="font-semibold text-white">
                {applicant.name}
              </strong>
              . {refundText}.
            </span>
          </div>
          <Link
            href="/auth/signup"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-(--spotlight) hover:underline"
          >
            <span>Try with free credits</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function MobileConsolePreview({ creditLabel }: { creditLabel: string }) {
  return (
    <div className="flex items-center justify-center px-4 py-6">
      <div className="w-full max-w-[336px] rounded-[34px] border border-white/20 bg-[#1B1726] p-2.5 shadow-[0_24px_56px_-20px_rgba(0,0,0,0.85)]">
        <div className="overflow-hidden rounded-[26px] border border-white/10 bg-[#0F0C16]">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#16121F] px-4 py-2 text-xs font-medium text-[#F7F3EF]/75">
            <span className="tabular-nums">9:41</span>
            <span aria-hidden className="h-3.5 w-16 rounded-full bg-black/80" />
            <SampleTag className="border-white/15 bg-white/8 text-[#F7F3EF]/75" />
          </div>

          <div className="space-y-3 p-4 text-left">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-semibold text-white">
                Applicants
              </p>
              <span className="text-xs font-medium text-emerald-300">
                Free to view
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-full bg-[#F7F3EF] px-2.5 py-0.5 font-semibold text-[#16121C]">
                All 18
              </span>
              <span className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[#F7F3EF]/85">
                Shortlisted 5
              </span>
              <span className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[#F7F3EF]/85">
                Selected 1
              </span>
            </div>

            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#171320]">
              {[
                {
                  name: "Divya N.",
                  detail: "Pitch + 2 reels",
                  status: "Shortlisted" as const,
                },
                {
                  name: "Karthik S.",
                  detail: "Audition video",
                  status: "Applied" as const,
                },
                {
                  name: "Kavya Reddy",
                  detail: "Day rate + take",
                  status: "Shortlisted" as const,
                },
              ].map((row) => (
                <div
                  key={row.name}
                  className="flex items-center justify-between gap-2 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {row.name}
                    </p>
                    <p className="truncate text-xs text-[#F7F3EF]/65">
                      {row.detail}
                    </p>
                  </div>
                  <StatusPill status={row.status} />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-[#F7F3EF]/75">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-(--spotlight)" />
                <span>Masked contacts</span>
              </span>
              <span className="font-semibold text-white">
                {creditLabel} to chat
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DesktopConsolePreview({
  filter,
  visibleApplicants,
  activeTakeId,
  chatPreviewId,
  creditLabel,
  refundText,
  onFilterChange,
  onToggleTake,
  onToggleChat,
}: {
  filter: ApplicantFilter;
  visibleApplicants: readonly SampleApplicant[];
  activeTakeId: string | null;
  chatPreviewId: string | null;
  creditLabel: string;
  refundText: string;
  onFilterChange: (next: ApplicantFilter) => void;
  onToggleTake: (id: string) => void;
  onToggleChat: (id: string) => void;
}) {
  return (
    <div className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-(--spotlight)">
            <Film className="h-3.5 w-3.5" />
            <span>Casting Call</span>
            <span className="text-white/30" aria-hidden>
              ·
            </span>
            <span className="font-normal text-[#F7F3EF]/70">
              Hyderabad · Telugu
            </span>
          </div>
          <h2 className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
            Lead role, Telugu web series
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <StatusPill status="Verified" />
          <StatusPill status="Live" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter sample applicants"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  active
                    ? "border-[#F7F3EF] bg-[#F7F3EF] text-[#16121C]"
                    : "border-white/12 bg-white/[0.04] text-[#F7F3EF]/80 hover:border-white/25 hover:text-white",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "tabular-nums text-xs",
                    active ? "text-[#16121C]/70" : "text-[#F7F3EF]/55",
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Free to review profiles &amp; takes</span>
        </span>
      </div>

      <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-[#171320]">
        {visibleApplicants.map((applicant) => (
          <ApplicantRow
            key={applicant.id}
            applicant={applicant}
            isTakeOpen={activeTakeId === applicant.id}
            isChatOpen={chatPreviewId === applicant.id}
            creditLabel={creditLabel}
            refundText={refundText}
            onToggleTake={() => onToggleTake(applicant.id)}
            onToggleChat={() => onToggleChat(applicant.id)}
          />
        ))}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F7F3EF]/65">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3 w-3 shrink-0 text-(--spotlight)" />
          <span>Contacts stay masked until you mark an applicant Selected</span>
        </span>
        <span>
          {creditLabel} per chat · {refundText}
        </span>
      </div>
    </div>
  );
}

function getApplicantsForFilter(filter: ApplicantFilter) {
  return filter === "all"
    ? SAMPLE_APPLICANTS.slice(0, 3)
    : SAMPLE_APPLICANTS.filter((item) => item.filterGroup === filter);
}

function HeroStageBackdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <LandingMedia
          id="IMG-COM-01"
          variant="backdrop"
          preload
          sizes="100vw"
          imageClassName="object-[72%_24%] opacity-55"
        />
        <div className="absolute inset-0 bg-[linear-gradient(96deg,#0B0910_0%,rgba(11,9,16,0.96)_38%,rgba(11,9,16,0.82)_62%,rgba(11,9,16,0.58)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,9,16,0.6)_0%,transparent_24%,transparent_72%,#0B0910_100%)]" />
      </div>
      <div aria-hidden className="tc-grain-layer opacity-20" />
    </>
  );
}

function ConsoleTopBar({
  viewport,
  onChangeViewport,
}: {
  viewport: PreviewViewport;
  onChangeViewport: (next: PreviewViewport) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#181421] px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="hidden items-center gap-1.5 sm:flex" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
        </div>
        <div className="min-w-0 flex-1 truncate rounded-full border border-white/10 bg-[#0B0910]/90 px-3.5 py-1 font-mono text-xs text-[#F7F3EF]/75">
          {project.domain}/company/listings/lead-telugu-web-series
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div
          role="group"
          aria-label="Preview layout"
          className="inline-flex items-center rounded-full border border-white/12 bg-[#0B0910] p-0.5 text-xs font-medium"
        >
          <button
            type="button"
            onClick={() => onChangeViewport("desktop")}
            aria-pressed={viewport === "desktop"}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
              viewport === "desktop"
                ? "bg-white/14 text-white"
                : "text-[#F7F3EF]/60 hover:text-white",
            )}
          >
            <Monitor className="h-3 w-3" />
            <span>Web</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewport("mobile")}
            aria-pressed={viewport === "mobile"}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
              viewport === "mobile"
                ? "bg-white/14 text-white"
                : "text-[#F7F3EF]/60 hover:text-white",
            )}
          >
            <Smartphone className="h-3 w-3" />
            <span>Mobile</span>
          </button>
        </div>

        <SampleTag className="border-white/15 bg-white/8 text-[#F7F3EF]/75" />
      </div>
    </div>
  );
}

export function CompaniesHero({
  unlockCost,
  refundHours,
}: {
  unlockCost?: number;
  refundHours?: number;
}) {
  const reduce = useReducedMotion() ?? false;
  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [filter, setFilter] = useState<ApplicantFilter>("all");
  const [activeTakeId, setActiveTakeId] = useState<string | null>("kavya");
  const [chatPreviewId, setChatPreviewId] = useState<string | null>(null);

  const creditLabel =
    typeof unlockCost === "number"
      ? `${unlockCost} ${unlockCost === 1 ? "credit" : "credits"}`
      : "1 credit";
  const refundText =
    typeof refundHours === "number"
      ? `Refunded if no reply in ${refundHours}h`
      : "Refunded if there is no reply";

  const visibleApplicants = getApplicantsForFilter(filter);

  const handleFilterChange = (next: ApplicantFilter) => {
    setFilter(next);
    setChatPreviewId(null);
    setActiveTakeId(getApplicantsForFilter(next)[0]?.id ?? null);
  };

  const handleToggleTake = (id: string) => {
    setActiveTakeId((prev) => (prev === id ? null : id));
    setChatPreviewId(null);
  };

  const handleToggleChat = (id: string) => {
    setChatPreviewId((prev) => (prev === id ? null : id));
    setActiveTakeId(null);
  };

  const motionFade = reduce ? false : { opacity: 0 };
  const motionExit = reduce ? undefined : { opacity: 0 };

  return (
    <section className="tc-hero dark relative overflow-x-clip bg-[#0B0910] pb-20 pt-24 text-[#F7F3EF] md:pb-28 md:pt-32 lg:pt-36">
      <HeroStageBackdrop />

      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-6 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[{ name: "For Companies", url: "/companies" }]}
          className="mb-8 text-[#F7F3EF]/70 [&_a]:text-[#F7F3EF]/70 [&_a:hover]:text-white [&_svg]:text-[#F7F3EF]/50 [&_span]:text-[#F7F3EF]"
        />

        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          <div className="lg:col-span-5">
            <div data-enter>
              <Eyebrow className="mb-6 text-(--spotlight)">
                For companies
              </Eyebrow>
            </div>

            <DisplayHeading
              size="lg"
              className="text-[#F7F3EF] lg:text-[clamp(2.35rem,3.3vw+0.5rem,3.65rem)] lg:leading-[1.04]"
            >
              Hire actors, creators and crew. Pay only to talk.
            </DisplayHeading>

            <div data-enter style={{ "--d": "500ms" } as CSSProperties}>
              <Lead className="mt-6 max-w-[46ch] text-base text-[#F7F3EF]/80 md:text-lg">
                Post casting calls and brand collaborations for free, compare
                applicants with their reels and auditions, and start a chat only
                with the people you want.
              </Lead>
            </div>

            <div
              data-enter
              style={{ "--d": "650ms" } as CSSProperties}
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <PrimaryLink href="/auth/signup">
                Post an opportunity free
                <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
              <SecondaryLink href="/pricing" onDark>
                See pricing
              </SecondaryLink>
            </div>

            <ul
              data-enter
              style={{ "--d": "800ms" } as CSSProperties}
              className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm font-medium text-[#F7F3EF]/78"
            >
              {HERO_NOTES.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 shrink-0 text-(--spotlight)" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div
            data-enter="clip"
            style={{ "--d": "300ms" } as CSSProperties}
            className="lg:col-span-7"
          >
            <m.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden rounded-[22px] border border-white/15 bg-[#120F19]/95"
            >
              <ConsoleTopBar
                viewport={viewport}
                onChangeViewport={setViewport}
              />

              <AnimatePresence initial={false} mode="wait">
                {viewport === "desktop" ? (
                  <m.div
                    key="desktop"
                    initial={motionFade}
                    animate={{ opacity: 1 }}
                    exit={motionExit}
                    transition={{ duration: 0.18 }}
                  >
                    <DesktopConsolePreview
                      filter={filter}
                      visibleApplicants={visibleApplicants}
                      activeTakeId={activeTakeId}
                      chatPreviewId={chatPreviewId}
                      creditLabel={creditLabel}
                      refundText={refundText}
                      onFilterChange={handleFilterChange}
                      onToggleTake={handleToggleTake}
                      onToggleChat={handleToggleChat}
                    />
                  </m.div>
                ) : (
                  <m.div
                    key="mobile"
                    initial={motionFade}
                    animate={{ opacity: 1 }}
                    exit={motionExit}
                    transition={{ duration: 0.18 }}
                  >
                    <MobileConsolePreview creditLabel={creditLabel} />
                  </m.div>
                )}
              </AnimatePresence>
            </m.div>
          </div>
        </div>
      </div>
    </section>
  );
}
