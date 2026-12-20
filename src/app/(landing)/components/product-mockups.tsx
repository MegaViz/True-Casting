"use client";

/**
 * Code-built product UI screens inside PhoneMockup and BrowserMockup (§4.2 & §15).
 * Every screen carries a SampleTag and uses Spotlight CSS tokens for light/dark parity.
 */
import { type ReactNode, useState } from "react";
import {
  SampleTag,
  StatusPill,
} from "@/app/(landing)/components/marketing-kit";
import {
  BadgeCheck,
  Bookmark,
  Check,
  CheckCircle2,
  Coins,
  Film,
  Flag,
  Lock,
  MapPin,
  Megaphone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UploadCloud,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

export type ProductUiId =
  | "UI-HOME-01"
  | "UI-HOME-02"
  | "UI-HOME-03"
  | "UI-HOME-04"
  | "UI-HOME-05"
  | "UI-HOME-06"
  | "UI-HOME-07"
  | "UI-HOME-08"
  | "UI-HOME-09"
  | "UI-HOME-10"
  | "UI-HOME-11"
  | "UI-TAL-01"
  | "UI-TAL-02"
  | "UI-COM-01"
  | "UI-COM-02"
  | "UI-COM-03"
  | "UI-COM-04"
  | "UI-BC-01"
  | "UI-CC-01"
  | "UI-CC-02"
  | "UI-SAF-01"
  | "UI-DL-01"
  | "UI-DL-02";

/* ── Device Frames ───────────────────────────────────────────────────────── */

export function PhoneMockup({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[336px] rounded-[34px] border border-border-strong bg-card p-2.5 shadow-[0_24px_56px_-24px_rgba(110,10,25,0.22)]",
        className,
      )}
    >
      <div className="overflow-hidden rounded-[26px] border border-border/70 bg-background">
        {/* Status bar + Dynamic island */}
        <div className="flex items-center justify-between border-b border-border/50 bg-surface-raised/80 px-4 py-2 text-[11px] font-medium text-muted-foreground">
          <span className="tabular-nums">9:41</span>
          <span
            aria-hidden
            className="h-3.5 w-16 rounded-full bg-foreground/90"
          />
          <SampleTag />
        </div>
        {title ? (
          <div className="border-b border-border/40 bg-surface/50 px-4 py-2 text-xs font-semibold text-foreground">
            {title}
          </div>
        ) : null}
        <div className="p-4 text-left">{children}</div>
      </div>
    </div>
  );
}

export function BrowserMockup({
  path = "/company/applicants",
  children,
  className,
}: {
  path?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-[20px] border border-border-strong bg-card shadow-[0_24px_60px_-28px_rgba(110,10,25,0.24)]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-raised px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
        </div>
        <div className="flex-1 truncate rounded-full border border-border/70 bg-background px-3 py-1 text-center font-mono text-[11px] text-muted-foreground">
          {project.domain}
          {path}
        </div>
        <SampleTag />
      </div>
      <div className="bg-background p-4 sm:p-5">{children}</div>
    </div>
  );
}

/* ── Hero Floating Cards (used directly on Home & Casting Calls heroes) ─── */

/* ── Interactive Profile Screen (UI-HOME-03 / UI-TAL-01) ────────────────── */

function TalentProfileScreen() {
  const [tab, setTab] = useState<"creator" | "casting">("creator");

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-display text-sm font-semibold text-foreground">
            Ananya Rao
          </p>
          <p className="text-xs text-muted-foreground">
            Hyderabad · Telugu, English, Hindi
          </p>
        </div>
        <StatusPill status="Verified" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {["Influencer", "Actor", "Anchor"].map((cat) => (
          <span
            key={cat}
            className="rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-[11px] font-medium text-foreground"
          >
            {cat}
          </span>
        ))}
      </div>

      <div
        role="tablist"
        aria-label="Profile tabs"
        className="grid grid-cols-2 rounded-full border border-border bg-surface-raised p-0.5 text-xs font-semibold"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "creator"}
          onClick={() => setTab("creator")}
          className={cn(
            "rounded-full py-1.5 transition-colors",
            tab === "creator"
              ? "bg-accent text-accent-ink"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Creator tab
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "casting"}
          onClick={() => setTab("casting")}
          className={cn(
            "rounded-full py-1.5 transition-colors",
            tab === "casting"
              ? "bg-accent text-accent-ink"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          Casting tab
        </button>
      </div>

      {tab === "creator" ? (
        <div className="space-y-2.5 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Platforms</span>
            <span className="font-medium text-foreground">
              Instagram · YouTube
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Niche</span>
            <span className="font-medium text-foreground">
              Beauty · Lifestyle
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Sample reels</span>
            <span className="font-medium text-accent-text">2 attached</span>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-2">
            <span className="text-muted-foreground">Rate card (Reel)</span>
            <span className="font-semibold text-foreground">
              Suggested · Editable
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Screen age & height</span>
            <span className="font-medium text-foreground">
              22–26 yrs · 5&apos;5&quot;
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Photos & showreel</span>
            <span className="font-medium text-accent-text">
              3 photos · 1 showreel
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Scene comfort</span>
            <span className="font-medium text-foreground">
              Drama, Comedy, Action
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-2">
            <span className="text-muted-foreground">Day rate</span>
            <span className="font-semibold text-foreground">Set by talent</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Unified Screen Renderer ─────────────────────────────────────────────── */

export function ProductScreen({
  id,
  className,
}: {
  id: ProductUiId;
  className?: string;
}) {
  if (id === "UI-COM-01") {
    return (
      <BrowserMockup
        path="/company/listings/lead-telugu-web-series"
        className={className}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="space-y-3 border-b border-border pb-4 md:col-span-4 md:border-b-0 md:border-r md:pb-0 md:pr-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-text">
              <Film className="h-3.5 w-3.5" />
              Casting Call
            </div>
            <p className="text-sm font-semibold text-foreground">
              Lead role, Telugu web series
            </p>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill status="Verified" />
              <StatusPill status="Live" />
            </div>
            <div className="space-y-1.5 pt-2 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Applied</span>
                <span className="font-semibold text-foreground">18</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Shortlisted</span>
                <span className="font-semibold text-foreground">5</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Selected</span>
                <span className="font-semibold text-foreground">1</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 md:col-span-8">
            <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>Applicants with audition videos</span>
              <span>Free to review</span>
            </div>
            {[
              {
                name: "Kavya Reddy",
                meta: "Hyderabad · Telugu · 5'5\"",
                quote: "Day rate quote included",
                status: "Shortlisted" as const,
              },
              {
                name: "Meghana Varma",
                meta: "Hyderabad · Telugu, Hindi",
                quote: "Audition attached · Pitch",
                status: "Applied" as const,
              },
            ].map((applicant) => (
              <div
                key={applicant.name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface-raised/60 p-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {applicant.name}
                    </span>
                    <StatusPill status={applicant.status} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {applicant.meta} · {applicant.quote}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-foreground">
                    Watch take
                  </span>
                  <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-ink">
                    Start chat · 1 credit
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </BrowserMockup>
    );
  }

  return <PhoneMockup className={className}>{renderPhoneBody(id)}</PhoneMockup>;
}

function renderPhoneBody(id: ProductUiId): ReactNode {
  switch (id) {
    case "UI-HOME-01":
    case "UI-DL-01":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-semibold text-foreground">
              Brand Collabs
            </span>
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["Paid", "Instagram", "Hyderabad"].map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-soft-ink"
              >
                {chip}
              </span>
            ))}
          </div>
          {[
            {
              title: "Skincare launch reel",
              brand: "D2C beauty brand",
              terms: "Paid · 1 Reel · #ad disclosure",
            },
            {
              title: "Festive kurta styling",
              brand: "Hyderabad apparel label",
              terms: "Paid + Barter · Telugu · #ad",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-border bg-surface-raised/60 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text">
                  <Megaphone className="h-3 w-3" />
                  Brand Collab
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">
                  #ad
                </span>
              </div>
              <p className="mt-1.5 text-xs font-semibold text-foreground">
                {item.title}
              </p>
              <p className="text-[11px] text-muted-foreground">{item.brand}</p>
              <p className="mt-2 border-t border-border/50 pt-2 text-[11px] text-foreground/80">
                {item.terms}
              </p>
            </div>
          ))}
        </div>
      );

    case "UI-HOME-02":
    case "UI-CC-01":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-semibold text-foreground">
              Casting Calls
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              Verified only
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {["Film & OTT", "Telugu", "Hyderabad"].map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-foreground"
              >
                {chip}
              </span>
            ))}
          </div>
          {[
            {
              title: "Lead role, Telugu web series",
              company: "OTT production house",
              meta: "Age 22–28 · Female · Audition video",
            },
            {
              title: "Supporting role, feature film",
              company: "Studio casting team",
              meta: "Age 35–42 · Male · Shoot in Hyderabad",
            },
          ].map((role) => (
            <div
              key={role.title}
              className="rounded-2xl border border-border bg-surface-raised/60 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text">
                  <Film className="h-3 w-3" />
                  Casting Call
                </span>
                <StatusPill status="Verified" />
              </div>
              <p className="mt-1.5 text-xs font-semibold text-foreground">
                {role.title}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {role.company}
              </p>
              <p className="mt-2 border-t border-border/50 pt-2 text-[11px] text-foreground/80">
                {role.meta}
              </p>
            </div>
          ))}
        </div>
      );

    case "UI-HOME-03":
    case "UI-TAL-01":
    case "UI-DL-02":
      return <TalentProfileScreen />;

    case "UI-HOME-04":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">
              Apply in one tap
            </p>
            <StatusPill status="Verified" />
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Auto-attached profile
            </p>
            <p className="mt-0.5 text-muted-foreground">
              Photos · Showreel · Category tags · Languages
            </p>
          </div>
          <div className="space-y-1.5 text-xs">
            <span className="font-medium text-muted-foreground">
              Your quote
            </span>
            <div className="rounded-xl border border-border bg-surface px-3 py-2 font-semibold text-foreground">
              Custom day rate attached
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <span className="font-medium text-muted-foreground">
              Short pitch
            </span>
            <div className="rounded-xl border border-border bg-surface px-3 py-2 text-muted-foreground">
              Native Telugu speaker, available on shoot dates in Hyderabad.
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-(--spotlight)/40 bg-(--spotlight-soft) px-3 py-2 text-[11px] text-(--spotlight-ink)">
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>Scene &amp; #ad disclosures reviewed</span>
          </div>
          <div className="rounded-full bg-accent py-2 text-center text-xs font-semibold text-accent-ink">
            Submit application
          </div>
        </div>
      );

    case "UI-HOME-05":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">
              Negotiation request
            </p>
            <StatusPill status="Pending" />
          </div>
          <div className="space-y-2 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Listed budget</span>
              <span className="font-medium text-foreground">Standard fee</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Preferred amount</span>
              <span className="font-semibold text-accent-text">
                Revised quote
              </span>
            </div>
            <div className="border-t border-border/60 pt-2">
              <span className="text-muted-foreground">Reason</span>
              <p className="mt-0.5 text-foreground">
                Includes two shoot days plus studio wardrobe preparation.
              </p>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            The company accepts or declines directly in the app.
          </p>
        </div>
      );

    case "UI-HOME-06":
    case "UI-TAL-02":
      return (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-foreground">
            My applications
          </p>
          <div className="rounded-2xl border border-border bg-surface-raised/60 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                Skincare launch reel
              </p>
              <StatusPill status="Shortlisted" />
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] font-medium text-muted-foreground">
              <span className="text-foreground">Applied</span>
              <span className="h-px flex-1 mx-1.5 bg-accent" />
              <span className="font-semibold text-accent-text">
                Shortlisted
              </span>
              <span className="h-px flex-1 mx-1.5 bg-border" />
              <span>Selected</span>
            </div>
          </div>
          <div className="divide-y divide-border/60 rounded-2xl border border-border bg-card px-3 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-foreground">
                Lead role, Telugu web series
              </span>
              <StatusPill status="Applied" />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-foreground">
                Festive ad, jewellery brand
              </span>
              <StatusPill status="Selected" />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-muted-foreground">
                Weekend cafe promo
              </span>
              <StatusPill status="Declined" />
            </div>
          </div>
        </div>
      );

    case "UI-HOME-07":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">
              Company verification
            </p>
            <StatusPill status="Under review" />
          </div>
          <div className="space-y-2 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            {[
              { label: "Mobile number confirmed", done: true },
              { label: "Work email verified by code", done: true },
              { label: "GSTIN & business proof", done: true },
              { label: "Team verification review", done: false },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-2"
              >
                <span className="text-foreground">{item.label}</span>
                {item.done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <StatusPill status="Pending" />
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Every company is verified before publishing Brand Collabs or Casting
            Calls.
          </p>
        </div>
      );

    case "UI-HOME-08":
    case "UI-COM-02":
      return (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-foreground">
            Post an opportunity
          </p>
          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-semibold">
            <span className="rounded-full bg-accent px-2 py-1 text-accent-ink">
              1. Basics
            </span>
            <span className="rounded-full bg-surface-2 px-2 py-1 text-muted-foreground">
              2. Requirements
            </span>
            <span className="rounded-full bg-surface-2 px-2 py-1 text-muted-foreground">
              3. Budget
            </span>
          </div>
          <div className="space-y-2 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <div>
              <span className="text-[11px] text-muted-foreground">Type</span>
              <p className="font-semibold text-foreground">
                Casting Call · Verified company
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                City &amp; languages
              </span>
              <p className="font-medium text-foreground">
                Hyderabad · Telugu, English
              </p>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground">
                Disclosures
              </span>
              <p className="font-medium text-foreground">
                Scene &amp; content notes included
              </p>
            </div>
          </div>
          <div className="rounded-full bg-foreground py-2 text-center text-xs font-semibold text-background">
            Continue to requirements
          </div>
        </div>
      );

    case "UI-HOME-09":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Applicants</p>
            <span className="text-[11px] font-medium text-muted-foreground">
              Free to view
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full bg-foreground px-2.5 py-0.5 font-semibold text-background">
              All 18
            </span>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-foreground">
              Shortlisted 5
            </span>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-foreground">
              Selected 1
            </span>
          </div>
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
          ].map((row) => (
            <div
              key={row.name}
              className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised/60 p-2.5 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground">{row.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {row.detail}
                </p>
              </div>
              <StatusPill status={row.status} />
            </div>
          ))}
        </div>
      );

    case "UI-HOME-10":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border/60 pb-2">
            <div>
              <p className="text-xs font-semibold text-foreground">
                Production house
              </p>
              <p className="text-[11px] text-muted-foreground">
                Lead role, Telugu web series
              </p>
            </div>
            <StatusPill status="Verified" />
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-(--spotlight)/40 bg-(--spotlight-soft) px-2.5 py-2 text-[11px] text-(--spotlight-ink)">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>Phone &amp; email masked •••• •••• until selected</span>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground">
                Agreed terms
              </span>
              <span className="text-[10px] font-medium text-muted-foreground">
                In writing
              </span>
            </div>
            <p className="text-muted-foreground">
              Amount · 2 shoot days · Hyderabad studio
            </p>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Text-only chat · 1 credit spent</span>
            <Coins className="h-3.5 w-3.5 text-(--spotlight)" />
          </div>
        </div>
      );

    case "UI-HOME-11":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">
              Audition upload
            </p>
            <StatusPill status="Viewed" />
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-soft-ink">
                <UploadCloud className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">
                  Scene_02_SelfTape.mp4
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Lead role, Telugu web series
                </p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px] font-medium">
              <span className="rounded bg-surface-2 py-1 text-muted-foreground">
                Uploading
              </span>
              <span className="rounded bg-surface-2 py-1 text-muted-foreground">
                Uploaded
              </span>
              <span className="rounded bg-surface-2 py-1 text-muted-foreground">
                Submitted
              </span>
              <span className="rounded bg-emerald-500/15 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                Viewed
              </span>
            </div>
          </div>
        </div>
      );

    case "UI-COM-03":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Siddharth Menon
              </p>
              <p className="text-xs text-muted-foreground">
                Actor · Hyderabad · Telugu, English
              </p>
            </div>
            <StatusPill status="Shortlisted" />
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <p className="font-semibold text-foreground">Negotiation request</p>
            <p className="mt-1 text-muted-foreground">
              Requested revised day rate due to night exterior schedule.
            </p>
            <div className="mt-2.5 flex gap-2">
              <span className="flex-1 rounded-full bg-accent py-1.5 text-center font-semibold text-accent-ink">
                Accept
              </span>
              <span className="flex-1 rounded-full border border-border bg-background py-1.5 text-center font-medium text-foreground">
                Decline
              </span>
            </div>
          </div>
        </div>
      );

    case "UI-COM-04":
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-full border border-border bg-surface-raised px-3 py-1.5 text-xs text-muted-foreground">
            <Search className="h-3.5 w-3.5" />
            <span>Search actors, creators, crew...</span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {["Actor", "Hyderabad", "Telugu", "Age 20–28"].map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-foreground"
              >
                {chip}
              </span>
            ))}
          </div>
          {["Rhea Kapoor · Actor, Model", "Arjun Varma · Actor, Voice"].map(
            (person) => (
              <div
                key={person}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised/60 p-2.5 text-xs"
              >
                <span className="font-medium text-foreground">{person}</span>
                <Bookmark className="h-3.5 w-3.5 text-accent" />
              </div>
            ),
          )}
        </div>
      );

    case "UI-BC-01":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text">
              <Megaphone className="h-3.5 w-3.5" />
              Brand Collab
            </span>
            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-foreground">
              Paid
            </span>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Summer sunscreen launch
            </p>
            <p className="text-xs text-muted-foreground">
              Instagram Reel · 1 Reel + 2 Stories
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <p className="font-medium text-foreground">
              Deliverables &amp; dates
            </p>
            <p className="text-muted-foreground">
              Draft review + live post link shared in chat once published.
            </p>
          </div>
          <div className="rounded-xl border border-(--spotlight)/40 bg-(--spotlight-soft) p-2.5 text-[11px] text-(--spotlight-ink)">
            <span className="font-semibold">ASCI #ad disclosure:</span> Accepted
            when applying so followers know it is a brand partnership.
          </div>
        </div>
      );

    case "UI-CC-02":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-text">
              <Film className="h-3.5 w-3.5" />
              Casting Call
            </span>
            <StatusPill status="Verified" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Supporting role, OTT thriller
            </p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <MapPin className="h-3 w-3" />
              Hyderabad · Telugu · 4 shoot days
            </p>
          </div>
          <div className="space-y-1.5 rounded-2xl border border-border bg-surface-raised/60 p-3 text-xs">
            <p className="font-semibold text-foreground">
              Scene &amp; content disclosures
            </p>
            <p className="text-muted-foreground">
              Night outdoor shoot, mild action sequence, stunts coordinator on
              set.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-2 text-[11px] text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>Guardian notice shown for roles under 18</span>
          </div>
        </div>
      );

    case "UI-SAF-01":
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">
              Report an issue
            </p>
            <Flag className="h-4 w-4 text-accent" />
          </div>
          <div className="space-y-1.5 text-xs">
            {[
              "Asked for a registration or audition fee",
              "Requested phone number before selection",
              "Abusive or unsafe message",
              "Misleading listing details",
            ].map((reason, idx) => (
              <div
                key={reason}
                className={cn(
                  "flex items-center justify-between rounded-xl border px-3 py-2",
                  idx === 0
                    ? "border-accent/50 bg-accent-soft text-accent-soft-ink font-medium"
                    : "border-border bg-surface-raised/50 text-foreground",
                )}
              >
                <span>{reason}</span>
                {idx === 0 ? <BadgeCheck className="h-3.5 w-3.5" /> : null}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 text-xs font-semibold">
            <span className="rounded-full border border-border py-1.5 text-center text-foreground">
              Block user
            </span>
            <span className="rounded-full bg-accent py-1.5 text-center text-accent-ink">
              Submit report
            </span>
          </div>
        </div>
      );
  }
}
