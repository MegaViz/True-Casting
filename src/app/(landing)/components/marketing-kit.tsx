"use client";

/**
 * Spotlight Marketing Kit — shared design primitives for all public pages.
 * Follows docs/LANDING_REDESIGN.md §3:
 * - Warm ivory (#FBF8F4) / Velvet night (#0B0910) + Premiere Red + Spotlight Gold
 * - Bricolage Grotesque display typography + Plus Jakarta Sans UI/body
 * - Sentence-case eyebrows, clean 1px hairlines, 20px cards / 24px media
 */
import { MotionConfig, m, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import { Reveal, RevealWords } from "@/app/(landing)/components/scroll-reveal";
import type { LandingMediaId } from "@/app/(landing)/utils/media";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  X,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

export type MarketingHref = ComponentProps<typeof Link>["href"];

function isPlainExternalHref(href: MarketingHref): boolean {
  return (
    typeof href === "string" &&
    (href.startsWith("http") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:"))
  );
}

/* ── Typography ──────────────────────────────────────────────────────────── */

/** Sentence-case section kicker: a hairline that draws in, then the label. */
export function Eyebrow({
  children,
  className,
  align = "left",
}: {
  children: ReactNode;
  className?: string;
  align?: "left" | "center";
}) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-3 text-sm font-semibold tracking-normal text-accent-text",
        align === "center" && "justify-center",
        className,
      )}
    >
      <span aria-hidden data-reveal="line" className="h-px w-8 bg-current" />
      <span>{children}</span>
    </p>
  );
}

/**
 * Display heading. Words rise out of a mask when scrolled into view; page
 * titles (h1, always at the top) play on first paint instead.
 */
export function DisplayHeading({
  as: Tag = "h1",
  size = "lg",
  animate,
  children,
  className,
}: {
  as?: "h1" | "h2" | "h3";
  size?: "xl" | "lg" | "md" | "sm";
  animate?: "scroll" | "load" | "none";
  children: ReactNode;
  className?: string;
}) {
  const mode = animate ?? (Tag === "h1" ? "load" : "scroll");
  const sizes = {
    xl: "text-[clamp(3rem,6.6vw+0.5rem,7.25rem)] leading-[0.94] tracking-[-0.045em]",
    lg: "text-[clamp(2.6rem,4.6vw+0.75rem,5rem)] leading-[0.98] tracking-[-0.04em]",
    md: "text-[clamp(2.2rem,3.4vw+0.75rem,3.9rem)] leading-[1.02] tracking-[-0.035em]",
    sm: "text-[clamp(1.5rem,1.6vw+0.75rem,2rem)] leading-[1.12] tracking-[-0.025em]",
  } as const;
  return (
    <Tag
      className={cn(
        "font-display font-bold text-balance text-foreground",
        sizes[size],
        className,
      )}
    >
      {mode === "none" ? (
        children
      ) : (
        <RevealWords auto={mode === "load"}>{children}</RevealWords>
      )}
    </Tag>
  );
}

/** Body L intro paragraph (20/18px, 1.55 line-height). */
export function Lead({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-lg leading-[1.55] text-muted-foreground text-pretty md:text-xl",
        className,
      )}
    >
      {children}
    </p>
  );
}

/* ── Action Links & Badges ───────────────────────────────────────────────── */

const buttonBase =
  "tc-btn inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-[background-color,border-color,color,translate] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.985]";

export function PrimaryLink({
  href,
  children,
  className,
}: {
  href: MarketingHref;
  children: ReactNode;
  className?: string;
}) {
  const cls = cn(
    buttonBase,
    "h-12 px-7 bg-accent text-accent-ink shadow-sm hover:-translate-y-0.5 hover:bg-accent-hover",
    className,
  );
  if (typeof href === "string" && isPlainExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export function SecondaryLink({
  href,
  children,
  className,
  onDark = false,
}: {
  href: MarketingHref;
  children: ReactNode;
  className?: string;
  onDark?: boolean;
}) {
  const cls = cn(
    buttonBase,
    "h-12 px-7 border",
    onDark
      ? "border-white/25 bg-white/10 text-white backdrop-blur-sm hover:border-white/45 hover:bg-white/15"
      : "border-border-strong bg-surface/80 text-foreground hover:border-foreground/30 hover:bg-surface-2",
    className,
  );
  if (typeof href === "string" && isPlainExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export function SampleTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-border/80 bg-surface-2 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wide text-muted-foreground",
        className,
      )}
    >
      Sample
    </span>
  );
}

export type StatusKind =
  | "Applied"
  | "Shortlisted"
  | "Selected"
  | "Declined"
  | "Under review"
  | "Verified"
  | "Pending"
  | "Viewed"
  | "Live"
  | "Uploading"
  | "Uploaded"
  | "Submitted"
  | "Failed";

export function StatusPill({
  status,
  className,
}: {
  status: StatusKind;
  className?: string;
}) {
  const styles: Record<StatusKind, string> = {
    Applied: "border-border bg-surface-2 text-foreground",
    Shortlisted:
      "border-(--spotlight)/40 bg-(--spotlight-soft) text-(--spotlight-ink)",
    Selected:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    Declined: "border-border/70 bg-muted/60 text-muted-foreground",
    "Under review":
      "border-(--spotlight)/40 bg-(--spotlight-soft) text-(--spotlight-ink)",
    Verified:
      "border-(--spotlight)/50 bg-(--spotlight-soft) text-(--spotlight-ink)",
    Pending:
      "border-(--spotlight)/40 bg-(--spotlight-soft) text-(--spotlight-ink)",
    Viewed:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    Live: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    Uploading: "border-border bg-surface-2 text-foreground",
    Uploaded: "border-border bg-surface-2 text-foreground",
    Submitted:
      "border-(--spotlight)/40 bg-(--spotlight-soft) text-(--spotlight-ink)",
    Failed: "border-destructive/35 bg-danger-bg text-danger",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        styles[status],
        className,
      )}
    >
      {status === "Verified" ? (
        <BadgeCheck className="h-3 w-3 shrink-0" />
      ) : (
        <span
          aria-hidden
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            status === "Selected" || status === "Viewed" || status === "Live"
              ? "bg-emerald-500"
              : status === "Shortlisted" ||
                  status === "Pending" ||
                  status === "Under review" ||
                  status === "Submitted"
                ? "bg-(--spotlight)"
                : status === "Failed"
                  ? "bg-danger"
                  : "bg-muted-foreground/60",
          )}
        />
      )}
      {status}
    </span>
  );
}

/* ── Structural Sections ─────────────────────────────────────────────────── */

export function Section({
  children,
  className,
  id,
  wide = false,
  bleed = false,
  velvet = false,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
  wide?: boolean;
  bleed?: boolean;
  velvet?: boolean;
}) {
  return (
    <section
      id={id}
      className={cn(
        "relative scroll-mt-24 py-24 md:py-36",
        velvet && "tc-velvet overflow-x-clip",
        className,
      )}
    >
      {bleed ? (
        children
      ) : (
        <div
          className={cn(
            "mx-auto w-full px-6 sm:px-8 lg:px-12",
            wide ? "max-w-[1360px]" : "max-w-[1200px]",
          )}
        >
          {children}
        </div>
      )}
    </section>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  lead,
  align = "left",
  onDark = false,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "left" | "center";
  onDark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-14 md:mb-20",
        align === "center" ? "mx-auto max-w-3xl text-center" : "max-w-3xl",
        className,
      )}
    >
      {eyebrow ? (
        <Eyebrow
          align={align}
          className={cn("mb-5", onDark && "text-(--spotlight)")}
        >
          {eyebrow}
        </Eyebrow>
      ) : null}
      <DisplayHeading
        as="h2"
        size="md"
        className={cn(onDark && "text-[#F7F3EF]")}
      >
        {title}
      </DisplayHeading>
      {lead ? (
        <Reveal delay={250}>
          <Lead
            className={cn(
              "mt-6",
              onDark && "text-[#F7F3EF]/75",
              align === "center" && "mx-auto",
            )}
          >
            {lead}
          </Lead>
        </Reveal>
      ) : null}
    </div>
  );
}

/* ── PageHero ────────────────────────────────────────────────────────────── */

function HeroBackdrop({
  backdropId,
  tone,
}: {
  backdropId: LandingMediaId;
  tone: "stage" | "velvet" | "photo";
}) {
  return (
    <div
      aria-hidden
      className="tc-parallax pointer-events-none absolute inset-0 -z-0 overflow-hidden"
    >
      <LandingMedia
        id={backdropId}
        variant="backdrop"
        preload
        sizes="100vw"
        imageClassName={cn(
          tone === "photo"
            ? "object-[72%_center] opacity-80 md:object-center"
            : "opacity-30",
        )}
      />
      <div
        className={cn(
          "absolute inset-0",
          tone === "photo"
            ? "bg-[linear-gradient(90deg,#0B0910_0%,rgba(11,9,16,0.92)_38%,rgba(11,9,16,0.68)_58%,rgba(11,9,16,0.18)_100%)]"
            : "bg-gradient-to-b from-[#1D1224]/85 via-[#0B0910]/80 to-[#0B0910]/95",
        )}
      />
    </div>
  );
}

function HeroNoteList({
  noteItems,
  isDarkSurface,
  centered,
}: {
  noteItems: readonly string[];
  isDarkSurface: boolean;
  centered: boolean;
}) {
  return (
    <ul
      data-enter
      style={{ "--d": "800ms" } as CSSProperties}
      className={cn(
        "mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-6 text-[13px] font-medium",
        isDarkSurface
          ? "border-white/12 text-[#F7F3EF]/75"
          : "border-border text-muted-foreground",
        centered && "justify-center",
      )}
    >
      {noteItems.map((item) => (
        <li key={item} className="inline-flex items-center gap-1.5">
          <Check
            className={cn(
              "h-3.5 w-3.5",
              isDarkSurface ? "text-(--spotlight)" : "text-accent",
            )}
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function HeroActions({
  primaryCta,
  secondaryCta,
  isDarkSurface,
  centered,
}: {
  primaryCta?: { label: string; href: MarketingHref };
  secondaryCta?: { label: string; href: MarketingHref };
  isDarkSurface: boolean;
  centered: boolean;
}) {
  if (!primaryCta && !secondaryCta) return null;
  return (
    <div
      data-enter
      style={{ "--d": "650ms" } as CSSProperties}
      className={cn(
        "mt-10 flex flex-col gap-3 sm:flex-row",
        centered && "sm:justify-center",
      )}
    >
      {primaryCta ? (
        <PrimaryLink href={primaryCta.href}>
          {primaryCta.label}
          <ArrowRight className="h-4 w-4" />
        </PrimaryLink>
      ) : null}
      {secondaryCta ? (
        <SecondaryLink href={secondaryCta.href} onDark={isDarkSurface}>
          {secondaryCta.label}
        </SecondaryLink>
      ) : null}
    </div>
  );
}

interface HeroCopyProps {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  primaryCta?: { label: string; href: MarketingHref };
  secondaryCta?: { label: string; href: MarketingHref };
  noteItems?: readonly string[];
  hasMedia: boolean;
  align: "left" | "center";
  isDarkSurface: boolean;
  isCentered: boolean;
  children?: ReactNode;
}

function HeroTextColumn({
  eyebrow,
  title,
  lead,
  primaryCta,
  secondaryCta,
  noteItems,
  hasMedia,
  align,
  isDarkSurface,
  isCentered,
  children,
}: HeroCopyProps) {
  return (
    <div className={cn("tc-exit", hasMedia && "lg:col-span-6")}>
      {eyebrow ? (
        <div data-enter>
          <Eyebrow
            align={hasMedia ? "left" : align}
            className={cn("mb-6", isDarkSurface && "text-(--spotlight)")}
          >
            {eyebrow}
          </Eyebrow>
        </div>
      ) : null}

      <DisplayHeading
        size="lg"
        className={cn(isDarkSurface && "text-[#F7F3EF]")}
      >
        {title}
      </DisplayHeading>

      {lead ? (
        <div data-enter style={{ "--d": "500ms" } as CSSProperties}>
          <Lead
            className={cn(
              "mt-7",
              isDarkSurface && "text-[#F7F3EF]/80",
              isCentered ? "mx-auto max-w-2xl" : "max-w-xl",
            )}
          >
            {lead}
          </Lead>
        </div>
      ) : null}

      <HeroActions
        primaryCta={primaryCta}
        secondaryCta={secondaryCta}
        isDarkSurface={isDarkSurface}
        centered={isCentered}
      />

      {noteItems && noteItems.length > 0 ? (
        <HeroNoteList
          noteItems={noteItems}
          isDarkSurface={isDarkSurface}
          centered={isCentered}
        />
      ) : null}

      {children ? (
        <div
          data-enter
          style={{ "--d": "900ms" } as CSSProperties}
          className="mt-8"
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export function PageHero({
  eyebrow,
  title,
  lead,
  primaryCta,
  secondaryCta,
  noteItems,
  media,
  backdropId,
  align = "left",
  tone = "stage",
  children,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  primaryCta?: { label: string; href: MarketingHref };
  secondaryCta?: { label: string; href: MarketingHref };
  noteItems?: readonly string[];
  media?: ReactNode;
  backdropId?: LandingMediaId;
  align?: "left" | "center";
  tone?: "stage" | "velvet" | "photo";
  children?: ReactNode;
  className?: string;
}) {
  const isDarkSurface = tone === "velvet" || tone === "photo";
  const isCentered = !media && align === "center";
  const containerLayout = media
    ? "grid grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-16"
    : isCentered
      ? "mx-auto max-w-4xl text-center"
      : "max-w-4xl text-left";

  return (
    <section
      className={cn(
        "tc-hero relative overflow-x-clip pb-24 pt-32 md:pb-32 md:pt-44",
        tone === "stage" && "tc-stage",
        tone === "velvet" && "tc-velvet",
        tone === "photo" && "bg-[#0B0910] text-[#F7F3EF]",
        className,
      )}
    >
      {tone === "stage" && <div aria-hidden className="tc-grain-layer" />}
      {backdropId ? <HeroBackdrop backdropId={backdropId} tone={tone} /> : null}

      <div className="relative z-10 mx-auto w-full max-w-[1280px] px-6 sm:px-8 lg:px-12">
        <div className={containerLayout}>
          <HeroTextColumn
            eyebrow={eyebrow}
            title={title}
            lead={lead}
            primaryCta={primaryCta}
            secondaryCta={secondaryCta}
            noteItems={noteItems}
            hasMedia={Boolean(media)}
            align={align}
            isDarkSurface={isDarkSurface}
            isCentered={isCentered}
          >
            {children}
          </HeroTextColumn>

          {media ? (
            <div
              data-enter="clip"
              style={{ "--d": "350ms" } as CSSProperties}
              className="lg:col-span-6"
            >
              {media}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ── SplitFeature & FeatureCard ──────────────────────────────────────────── */

export function SplitFeature({
  eyebrow,
  title,
  body,
  bullets,
  link,
  footnote,
  media,
  mediaPosition = "right",
  children,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  body?: ReactNode;
  bullets?: readonly string[];
  link?: { label: string; href: MarketingHref };
  footnote?: string;
  media: ReactNode;
  mediaPosition?: "left" | "right";
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-20",
        className,
      )}
    >
      <div
        className={cn(
          "space-y-7 lg:col-span-6",
          mediaPosition === "left" && "lg:order-2",
        )}
      >
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <DisplayHeading as="h2" size="md">
          {title}
        </DisplayHeading>
        {body ? (
          <Reveal delay={150}>
            <p className="max-w-xl text-base leading-[1.65] text-muted-foreground md:text-lg">
              {body}
            </p>
          </Reveal>
        ) : null}
        {bullets && bullets.length > 0 ? (
          <ul
            data-reveal="stagger"
            style={{ "--d": "250ms" } as CSSProperties}
            className="divide-y divide-border/70 border-y border-border/70"
          >
            {bullets.map((bullet) => (
              <li
                key={bullet}
                className="flex items-start gap-3 py-3.5 text-[15px] leading-relaxed text-foreground/90"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
        {link ? (
          <div className="pt-1">
            <Link
              href={link.href}
              className="tc-btn group inline-flex items-center gap-2 text-sm font-semibold text-accent-text transition-colors hover:text-accent"
            >
              <span className="tc-link">{link.label}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : null}
        {footnote ? (
          <p className="text-[13px] font-medium text-muted-foreground">
            {footnote}
          </p>
        ) : null}
      </div>

      <div
        data-reveal="clip"
        className={cn(
          "tc-parallax lg:col-span-6",
          mediaPosition === "left" && "lg:order-1",
        )}
      >
        {media}
      </div>
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  body,
  link,
  eyebrow,
  onDark = false,
  className,
  children,
}: {
  icon?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  link?: { label: string; href: MarketingHref };
  eyebrow?: string;
  onDark?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-reveal="up"
      className={cn(
        "tc-vf tc-vf-hover group flex h-full flex-col justify-between rounded-[12px] border p-7 md:p-8",
        onDark
          ? "border-white/12 bg-white/[0.04] text-[#F7F3EF] hover:border-white/25 hover:bg-white/[0.07]"
          : "border-border bg-card text-foreground hover:border-border-strong",
        className,
      )}
    >
      <div>
        {eyebrow ? (
          <div
            className={cn(
              "mb-4 font-mono text-xs font-semibold",
              onDark ? "text-(--spotlight)" : "text-accent-text",
            )}
          >
            {eyebrow}
          </div>
        ) : null}
        {icon ? (
          <div
            className={cn(
              "mb-6 inline-flex h-11 w-11 items-center justify-center rounded-[8px] border transition-[background-color,color,border-color] duration-300",
              onDark
                ? "border-(--spotlight)/30 bg-(--spotlight)/10 text-(--spotlight)"
                : "border-border bg-surface-raised text-accent group-hover:border-accent group-hover:bg-accent group-hover:text-accent-ink",
            )}
          >
            {icon}
          </div>
        ) : null}
        <h3
          className={cn(
            "font-display text-xl font-bold tracking-[-0.02em] md:text-[23px]",
            onDark ? "text-[#F7F3EF]" : "text-foreground",
          )}
        >
          {title}
        </h3>
        {body ? (
          <p
            className={cn(
              "mt-3 text-[15px] leading-relaxed",
              onDark ? "text-[#F7F3EF]/75" : "text-muted-foreground",
            )}
          >
            {body}
          </p>
        ) : null}
        {children ? <div className="mt-5">{children}</div> : null}
      </div>

      {link ? (
        <div className="mt-7 pt-2">
          <Link
            href={link.href}
            className={cn(
              "tc-btn inline-flex items-center gap-1.5 text-sm font-semibold transition-colors",
              onDark
                ? "text-(--spotlight) hover:text-white"
                : "text-accent-text hover:text-accent",
            )}
          >
            <span className="tc-link">{link.label}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
/* ── StepTimeline ────────────────────────────────────────────────────────── */
export interface TimelineStep {
  title: string;
  description: string;
  badge?: string;
}

function VerticalStep({
  step,
  index,
  activeIndex,
  onSelectStep,
}: {
  step: TimelineStep;
  index: number;
  activeIndex?: number;
  onSelectStep?: (index: number) => void;
}) {
  const interactive = typeof onSelectStep === "function";
  const isActive = activeIndex === index;
  const isDone = typeof activeIndex === "number" && index < activeIndex;
  const content = (
    <>
      <span
        className={cn(
          "absolute -left-14 top-5 inline-flex h-10 w-10 items-center justify-center rounded-full border font-mono text-xs font-semibold transition-colors duration-300",
          isActive || isDone || !interactive
            ? "border-accent bg-accent text-accent-ink"
            : "border-border bg-background text-muted-foreground",
        )}
      >
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <h3
          className={cn(
            "font-display text-lg font-bold tracking-[-0.02em] transition-colors md:text-xl",
            isActive || !interactive ? "text-foreground" : "text-foreground/70",
          )}
        >
          {step.title}
        </h3>
        {step.badge ? (
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {step.badge}
          </span>
        ) : null}
      </div>
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-500 ease-out",
          !interactive || isActive
            ? "grid-rows-[1fr] opacity-100"
            : "grid-rows-[0fr] opacity-0",
        )}
      >
        <p className="overflow-hidden pt-2 text-[15px] leading-relaxed text-muted-foreground">
          {step.description}
        </p>
      </div>
    </>
  );

  return (
    <li className="relative">
      {interactive ? (
        <button
          type="button"
          onClick={() => onSelectStep(index)}
          aria-current={isActive ? "step" : undefined}
          aria-expanded={isActive}
          className={cn(
            "relative w-full rounded-[12px] border px-6 py-5 text-left transition-[background-color,border-color] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isActive
              ? "border-border-strong bg-card"
              : "border-transparent hover:bg-card/60",
          )}
        >
          {content}
        </button>
      ) : (
        <div className="relative rounded-[12px] border border-border bg-card px-6 py-5">
          {content}
        </div>
      )}
    </li>
  );
}

export function StepTimeline({
  steps,
  layout = "vertical",
  activeIndex,
  onSelectStep,
  className,
}: {
  steps: readonly TimelineStep[];
  layout?: "horizontal" | "vertical";
  activeIndex?: number;
  onSelectStep?: (index: number) => void;
  className?: string;
}) {
  if (layout === "horizontal") {
    return (
      <div className={cn("relative", className)}>
        <div
          aria-hidden
          className="pointer-events-none absolute left-0 right-0 top-5 hidden h-px bg-border md:block"
        >
          <div className="tc-grow h-full w-full bg-accent" />
        </div>
        <div
          data-reveal="stagger"
          className={cn(
            "relative grid grid-cols-1 gap-10 md:grid-cols-3 lg:grid-cols-4",
            steps.length === 3 && "lg:grid-cols-3",
            steps.length === 5 && "lg:grid-cols-5",
          )}
        >
          {steps.map((step, index) => {
            const isActive = activeIndex === index;
            return (
              <div key={step.title} className="relative flex flex-col">
                <div className="relative z-10 mb-6 flex items-center gap-3">
                  <span
                    className={cn(
                      "inline-flex h-10 w-10 items-center justify-center rounded-full border font-mono text-xs font-semibold transition-colors",
                      isActive
                        ? "border-accent bg-accent text-accent-ink"
                        : "border-border bg-background text-foreground",
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {step.badge ? (
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {step.badge}
                    </span>
                  ) : null}
                </div>
                <h3 className="font-display text-xl font-bold tracking-[-0.02em] text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const interactive = typeof onSelectStep === "function";
  const progress =
    interactive && typeof activeIndex === "number"
      ? (activeIndex + 1) / steps.length
      : 1;

  return (
    <ol
      data-reveal="stagger"
      className={cn("relative space-y-2 pl-14", className)}
    >
      {/* Rail fills up to the active step. */}
      <li
        aria-hidden
        className="pointer-events-none absolute bottom-6 left-[19px] top-6 w-px list-none bg-border"
      >
        <span
          className="block h-full w-full origin-top bg-accent transition-[scale] duration-700 ease-out"
          style={{ scale: `1 ${progress}` }}
        />
      </li>
      {steps.map((step, index) => (
        <VerticalStep
          key={step.title}
          step={step}
          index={index}
          activeIndex={activeIndex}
          onSelectStep={onSelectStep}
        />
      ))}
    </ol>
  );
}

/* ── AudienceSwitch ──────────────────────────────────────────────────────── */

export function AudienceSwitch<T extends string>({
  options,
  value,
  onChange,
  layoutId = "audience-switch-pill",
  className,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  layoutId?: string;
  className?: string;
}) {
  const reduce = useReducedMotion() ?? false;
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <MotionConfig reducedMotion="user">
      <div
        role="tablist"
        aria-label="Choose audience"
        className={cn(
          "inline-flex max-w-full overflow-x-auto scrollbar-hide rounded-full border border-border bg-surface-raised p-1",
          className,
        )}
      >
        {options.map((opt, index) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                buttonRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(opt.value)}
              onKeyDown={(event) => {
                let next = -1;
                if (event.key === "ArrowRight")
                  next = (index + 1) % options.length;
                else if (event.key === "ArrowLeft")
                  next = (index - 1 + options.length) % options.length;
                else if (event.key === "Home") next = 0;
                else if (event.key === "End") next = options.length - 1;
                if (next >= 0) {
                  event.preventDefault();
                  onChange(options[next].value);
                  buttonRefs.current[next]?.focus();
                }
              }}
              className={cn(
                "relative shrink-0 rounded-full px-5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "text-accent-ink"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {active ? (
                <m.span
                  layoutId={layoutId}
                  transition={
                    reduce
                      ? { duration: 0 }
                      : { duration: 0.25, ease: [0.16, 1, 0.3, 1] }
                  }
                  className="absolute inset-0 rounded-full bg-accent"
                />
              ) : null}
              <span className="relative z-10">{opt.label}</span>
            </button>
          );
        })}
      </div>
    </MotionConfig>
  );
}

/* ── CompareTable ────────────────────────────────────────────────────────── */

export interface CompareRow {
  without: string;
  withPlatform: string;
}

export function CompareTable({
  rows,
  withoutLabel = `Without ${project.name}`,
  withLabel = `With ${project.name}`,
  className,
}: {
  rows: readonly CompareRow[];
  withoutLabel?: string;
  withLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[12px] border border-border bg-card",
        className,
      )}
    >
      <div className="hidden grid-cols-2 border-b border-border md:grid">
        <div className="px-7 py-5 text-sm font-semibold text-muted-foreground">
          {withoutLabel}
        </div>
        <div className="border-l border-border bg-[#0B0910] px-7 py-5 text-sm font-semibold text-[#F7F3EF]">
          {withLabel}
        </div>
      </div>

      <div data-reveal="stagger" className="divide-y divide-border">
        {rows.map((row) => (
          <div
            key={row.without}
            className="group grid grid-cols-1 md:grid-cols-2"
          >
            <div className="flex items-start gap-3 px-7 py-6 text-[15px] leading-relaxed text-muted-foreground line-through decoration-transparent transition-colors group-hover:decoration-accent/50">
              <X className="mt-1 h-4 w-4 shrink-0 text-accent/70" />
              <div>
                <span className="mb-1 block text-xs font-semibold text-muted-foreground/80 no-underline md:hidden">
                  {withoutLabel}
                </span>
                <span>{row.without}</span>
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-border/60 bg-surface-raised/40 px-7 py-6 text-[15px] font-medium leading-relaxed text-foreground transition-colors group-hover:bg-surface-raised md:border-l md:border-t-0">
              <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-accent" />
              <div>
                <span className="mb-1 block text-xs font-semibold text-accent-text md:hidden">
                  {withLabel}
                </span>
                <span>{row.withPlatform}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── StoreBadges ─────────────────────────────────────────────────────────── */

// Official artwork from Apple and Google; their guidelines forbid recoloring or redrawing it.
const STORE_BADGES = [
  {
    store: "App Store",
    label: "Download on the App Store",
    href: project.apps.appStore,
    src: "/badges/app-store.svg",
    width: 120,
    height: 40,
  },
  {
    store: "Google Play",
    label: "Get it on Google Play",
    href: project.apps.playStore,
    src: "/badges/google-play.png",
    width: 564,
    height: 168,
  },
] as const;

export function StoreBadges({
  size = "md",
  onDark = false,
  className,
}: {
  size?: "md" | "lg";
  onDark?: boolean;
  className?: string;
}) {
  const isComingSoon = !project.apps.appStore && !project.apps.playStore;

  return (
    <div className={cn("inline-flex flex-col gap-2.5", className)}>
      <div className="flex flex-wrap items-center gap-3">
        {STORE_BADGES.map(({ store, label, href, src, width, height }) => {
          const badge = (
            // biome-ignore lint/correctness/useJsxKeyInIterable: not the returned element; the <a>/<span> wrapping it carries the key
            <Image
              src={src}
              alt={href ? label : `${store}, coming soon`}
              width={width}
              height={height}
              unoptimized
              className={cn("w-auto", size === "lg" ? "h-12" : "h-10")}
            />
          );
          return href ? (
            <a
              key={store}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {badge}
            </a>
          ) : (
            <span key={store}>{badge}</span>
          );
        })}
      </div>
    </div>
  );
}

/* ── CtaBand (§5.3) ──────────────────────────────────────────────────────── */

export function CtaBand({
  variant = "default",
  title,
  lead,
  primary,
  secondary,
}: {
  variant?: "default" | "talent" | "companies";
  title?: ReactNode;
  lead?: string;
  primary?: { label: string; href: MarketingHref };
  secondary?: { label: string; href: MarketingHref };
}) {
  const defaults = {
    default: {
      title: "Your next role could be one tap away.",
      lead: "Free for talent. Free to post for companies. Verified where it matters.",
      primary: {
        label: "Create your free profile",
        href: "/auth/signup" as MarketingHref,
      },
      secondary: {
        label: "Post an opportunity free",
        href: "/auth/signup" as MarketingHref,
      },
    },
    talent: {
      title: "Your next role is one profile away.",
      lead: "Free to join, free to apply, and your number stays hidden until you're selected.",
      primary: {
        label: "Create your free profile",
        href: "/auth/signup" as MarketingHref,
      },
      secondary: undefined,
    },
    companies: {
      title: "Find the right face by Friday.",
      lead: "Post your first opportunity in minutes. You only pay when you want to talk.",
      primary: {
        label: "Post an opportunity free",
        href: "/auth/signup" as MarketingHref,
      },
      secondary: { label: "See pricing", href: "/pricing" as MarketingHref },
    },
  } as const;

  const resolvedTitle = title ?? defaults[variant].title;
  const resolvedLead = lead ?? defaults[variant].lead;
  const resolvedPrimary = primary ?? defaults[variant].primary;
  const resolvedSecondary =
    secondary === undefined ? defaults[variant].secondary : secondary;

  return (
    <section className="tc-velvet tc-widen relative overflow-hidden py-28 md:py-44">
      <div
        aria-hidden
        className="tc-zoom pointer-events-none absolute inset-0 -z-0 overflow-hidden"
      >
        <LandingMedia
          id="IMG-CTA-01"
          variant="backdrop"
          sizes="100vw"
          imageClassName="opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0910]/95 via-[#0B0910]/70 to-[#0B0910]/85" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
        <div className="tc-vf mx-auto max-w-4xl px-6 py-14 text-center text-white/35 sm:px-14 md:py-20">
          <DisplayHeading as="h2" size="lg" className="text-[#F7F3EF]">
            {resolvedTitle}
          </DisplayHeading>
          <Reveal delay={300}>
            <p className="mx-auto mt-6 max-w-xl text-lg leading-[1.55] text-[#F7F3EF]/80">
              {resolvedLead}
            </p>
          </Reveal>
          <Reveal
            delay={450}
            className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row"
          >
            <PrimaryLink href={resolvedPrimary.href}>
              {resolvedPrimary.label}
              <ArrowRight className="h-4 w-4" />
            </PrimaryLink>
            {resolvedSecondary ? (
              <SecondaryLink href={resolvedSecondary.href} onDark>
                {resolvedSecondary.label}
              </SecondaryLink>
            ) : null}
          </Reveal>
          <Reveal delay={600} className="mt-10 flex justify-center">
            <StoreBadges onDark />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── StickyMobileCta (§2.3) ──────────────────────────────────────────────── */

export function StickyMobileCta({
  label,
  href,
  heroSentinelId = "page-hero-sentinel",
}: {
  label: string;
  href: MarketingHref;
  heroSentinelId?: string;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sentinel = document.getElementById(heroSentinelId);
    const scroller = document.getElementById("landing-scroll-container");
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
        }
      },
      { root: scroller ?? null, threshold: 0 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [heroSentinelId]);

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-md md:hidden">
      <PrimaryLink href={href} className="w-full">
        {label}
        <ArrowRight className="h-4 w-4" />
      </PrimaryLink>
    </div>
  );
}

/* ── Legacy Compatibility Helpers (re-styled to Spotlight) ───────────────── */
