/**
 * Home S1 — Casting-room hero, category reel and Hyderabad field notes:
 * - Velvet stage: the headline rises word by word on first paint while three
 *   reels of real cast frames drift past in opposite directions
 * - Split action panels below: Brand Collabs (Premiere Red) | Casting Calls (ivory)
 * - Oversized category reel (filled and outlined type with viewfinder frames)
 *   that also slides sideways with the page
 * - Four Hyderabad field-note frames that open like a curtain on scroll
 * Motion lives in landing.css (data-enter, data-reveal, tc-* classes) and stops
 * under prefers-reduced-motion.
 */
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, Fragment } from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import { RevealWords } from "@/app/(landing)/components/scroll-reveal";
import { TALENT_CATEGORIES } from "@/app/(landing)/utils/media";
import { ArrowRight, ArrowUpRight, Check } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface CastFrame {
  src: string;
  alt: string;
  caption: string;
}

const CAST_FRAMES = {
  creatorReel: {
    src: "/images/landing/categories/01-influencer.webp",
    alt: "Creator filming a skincare reel at a vanity with a ring light",
    caption: "TAKE 04 · CREATOR REEL",
  },
  brandCollab: {
    src: "/images/landing/brand-collabs/01-skincare-unboxing.webp",
    alt: "Creator filming a brand product unboxing on a tripod phone",
    caption: "BRAND COLLAB · HYD",
  },
  performer: {
    src: "/images/landing/categories/04-dancer.webp",
    alt: "Dancer captured mid-movement under warm studio light",
    caption: "PERFORMER · STUDIO",
  },
  goldenHour: {
    src: "/images/landing/home/02-rooftop-creator.webp",
    alt: "Creator filming a short video on a rooftop at sunset",
    caption: "GOLDEN HOUR · HYD",
  },
  screenTest: {
    src: "/images/landing/categories/02-actor.webp",
    alt: "Actor delivering dialogue in front of a dark backdrop",
    caption: "TAKE 02 · SCREEN TEST",
  },
  leadRole: {
    src: "/images/landing/home/01-hero-talent.webp",
    alt: "Actress rehearsing lines from a script in a film studio",
    caption: "LEAD ROLE · HYDERABAD",
  },
  editorial: {
    src: "/images/landing/categories/03-model.webp",
    alt: "Model posing in a silk saree on a studio cyclorama",
    caption: "EDITORIAL · MODEL",
  },
  stage: {
    src: "/images/landing/categories/05-anchor.webp",
    alt: "Anchor holding a handheld mic under warm stage lights",
    caption: "STAGE · HYDERABAD",
  },
} satisfies Record<string, CastFrame>;

/** Three reels; the middle one runs the other way. */
const REELS: readonly { frames: readonly CastFrame[]; duration: string }[] = [
  {
    frames: [CAST_FRAMES.leadRole, CAST_FRAMES.creatorReel, CAST_FRAMES.stage],
    duration: "52s",
  },
  {
    frames: [
      CAST_FRAMES.brandCollab,
      CAST_FRAMES.editorial,
      CAST_FRAMES.screenTest,
    ],
    duration: "60s",
  },
  {
    frames: [
      CAST_FRAMES.goldenHour,
      CAST_FRAMES.performer,
      CAST_FRAMES.leadRole,
    ],
    duration: "56s",
  },
];

const HERO_TRUST_ITEMS = [
  "Free for talent",
  "Verified brands & producers",
  "Hyderabad first",
] as const;

const FIELD_FRAMES = [
  {
    index: "01",
    label: "CREATOR MODE",
    mediaId: "IMG-HOME-02" as const,
    spanClass: "md:col-span-5 aspect-[4/5] md:aspect-[4/4.6]",
  },
  {
    index: "02",
    label: "BEHIND THE TAKE",
    mediaId: "IMG-HOME-03" as const,
    spanClass: "md:col-span-3 aspect-[4/3] md:aspect-[3/3.8] md:mb-24",
  },
  {
    index: "03",
    label: "PEOPLE ON SET",
    mediaId: "IMG-HOME-08" as const,
    spanClass: "md:col-span-4 aspect-[4/3] md:aspect-[4/4.2] md:mb-10",
  },
  {
    index: "04",
    label: "EYES ON FRAME",
    mediaId: "IMG-CAT-09" as const,
    spanClass: "md:col-span-4 md:col-start-3 aspect-square md:aspect-[4/3]",
  },
] as const;

const CATEGORY_ROWS = [
  TALENT_CATEGORIES.slice(0, 6),
  TALENT_CATEGORIES.slice(6),
] as const;

function ReelFrame({
  frame,
  eager = false,
}: {
  frame: CastFrame;
  eager?: boolean;
}) {
  return (
    <figure className="tc-vf tc-vf-hover group relative overflow-hidden rounded-[6px] bg-[#16121C] text-white">
      <div className="relative aspect-[3/4]">
        <Image
          src={frame.src}
          alt={frame.alt}
          fill
          loading={eager ? "eager" : undefined}
          sizes="(max-width: 1024px) 33vw, 220px"
          className="object-cover object-top transition-[scale] duration-700 ease-out group-hover:scale-[1.06]"
        />
      </div>
      <figcaption className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-3 pb-2.5 pt-10 font-mono text-[9px] font-semibold tracking-[0.1em] text-white/85">
        {frame.caption}
      </figcaption>
    </figure>
  );
}

function ActionPanel({
  tone,
  title,
  body,
  primary,
  secondary,
}: {
  tone: "red" | "ivory";
  title: string;
  body: string;
  primary: { label: string; href: "/auth/signup" | "/companies" };
  secondary: { label: string; href: "/brand-collabs" | "/casting-calls" };
}) {
  const red = tone === "red";
  return (
    <div
      className={cn(
        "group relative overflow-hidden px-6 py-14 sm:px-10 lg:px-14 lg:py-20",
        red ? "bg-accent text-white" : "bg-[#F7F3EF] text-[#16121C]",
      )}
    >
      <ArrowUpRight
        aria-hidden
        className={cn(
          "absolute right-6 top-8 h-10 w-10 transition-transform duration-700 ease-out group-hover:rotate-45 sm:right-10 lg:right-14 lg:top-14 lg:h-14 lg:w-14",
          red ? "text-white/40" : "text-[#16121C]/25",
        )}
      />
      <div className="max-w-lg">
        <h2 className="font-display text-[clamp(2.4rem,4vw+0.5rem,4.25rem)] font-bold leading-[0.95] tracking-[-0.04em]">
          <RevealWords>{title}</RevealWords>
        </h2>
        <p
          data-reveal="up"
          style={{ "--d": "200ms" } as CSSProperties}
          className={cn(
            "mt-5 max-w-md text-base leading-relaxed md:text-lg",
            red ? "text-white/90" : "text-[#16121C]/75",
          )}
        >
          {body}
        </p>
        <div
          data-reveal="up"
          style={{ "--d": "320ms" } as CSSProperties}
          className="mt-8 flex flex-wrap items-center gap-3"
        >
          <Link
            href={primary.href}
            className={cn(
              "tc-btn inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-sm font-semibold transition-[background-color,translate] duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2",
              red
                ? "bg-[#0B0910] text-white hover:bg-[#1B1626] focus-visible:ring-white"
                : "bg-[#16121C] text-[#F7F3EF] hover:bg-accent focus-visible:ring-accent",
            )}
          >
            <span>{primary.label}</span>
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <Link
            href={secondary.href}
            className={cn(
              "tc-btn inline-flex h-12 items-center gap-1.5 rounded-full border px-5 text-sm font-semibold transition-colors",
              red
                ? "border-white/40 text-white hover:bg-white/15"
                : "border-[#16121C]/20 text-[#16121C] hover:border-[#16121C]/50",
            )}
          >
            <span>{secondary.label}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function HeroSection() {
  return (
    <>
      {/* ── Casting-room stage ──────────────────────────────────────────── */}
      <section className="tc-hero relative overflow-hidden bg-[#07060B] pt-16 text-[#F7F3EF] md:pt-[72px]">
        <div aria-hidden className="tc-grain-layer opacity-25" />

        <div className="relative mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-12 px-6 pb-16 pt-12 sm:px-8 lg:min-h-[calc(100svh-72px)] lg:grid-cols-12 lg:gap-10 lg:px-12 lg:pb-20 lg:pt-10">
          <div className="tc-exit relative z-10 flex flex-col justify-center lg:col-span-7">
            <div
              data-enter
              className="mb-8 inline-flex w-fit items-center gap-2.5 rounded-full border border-white/20 px-4 py-1.5 text-xs font-semibold text-[#F7F3EF]"
            >
              <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />
              <span>Now open in Hyderabad</span>
            </div>

            <h1 className="font-display text-[clamp(3.25rem,7.4vw+0.5rem,8.75rem)] font-bold leading-[0.9] tracking-[-0.05em] text-white">
              <RevealWords auto>
                <>
                  Casting Calls.
                  <br />
                  <span className="text-(--spotlight)">Brand Collabs.</span>
                </>
              </RevealWords>
            </h1>

            <p
              data-enter
              style={{ "--d": "650ms" } as CSSProperties}
              className="mt-8 max-w-xl text-lg leading-relaxed text-[#F7F3EF]/75 md:text-xl"
            >
              Actors, creators and film crew apply to verified brand collabs and
              casting calls from one profile—with contact details hidden until
              you&apos;re selected.
            </p>

            <ul
              data-enter
              style={{ "--d": "850ms" } as CSSProperties}
              className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/12 pt-6 text-xs font-semibold uppercase tracking-[0.08em] text-[#F7F3EF]/80"
            >
              {HERO_TRUST_ITEMS.map((item) => (
                <li key={item} className="inline-flex items-center gap-2">
                  <Check
                    className="h-3.5 w-3.5 shrink-0 text-(--spotlight)"
                    aria-hidden
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Three reels of cast frames */}
          <div
            aria-hidden
            data-enter="clip"
            style={{ "--d": "250ms" } as CSSProperties}
            className="relative grid h-[460px] grid-cols-3 gap-3 sm:h-[560px] lg:col-span-5 lg:h-[min(80svh,760px)]"
          >
            {REELS.map((reel, r) => (
              <div
                key={reel.duration}
                className={cn("tc-reel", r === 1 && "-mt-16")}
              >
                <div
                  className="tc-reel-track"
                  data-dir={r === 1 ? "down" : undefined}
                  style={{ "--dur": reel.duration } as CSSProperties}
                >
                  {[0, 1].map((copy) => (
                    <div key={copy} className="flex flex-col gap-3 pb-3">
                      {reel.frames.map((frame) => (
                        <ReelFrame
                          key={frame.caption}
                          frame={frame}
                          eager={copy === 0}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Split action panels */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2">
          <ActionPanel
            tone="red"
            title="Brand Collabs"
            body="Find credible creators or apply to paid and barter briefs from verified brands and agencies."
            primary={{ label: "Create free profile", href: "/auth/signup" }}
            secondary={{ label: "Explore collabs", href: "/brand-collabs" }}
          />
          <ActionPanel
            tone="ivory"
            title="Casting Calls"
            body="Cast actors, models, dancers and crew for films, OTT, ads and everything between."
            primary={{ label: "Post a casting call", href: "/companies" }}
            secondary={{ label: "Explore roles", href: "/casting-calls" }}
          />
        </div>
      </section>

      {/* ── Category reel ───────────────────────────────────────────────── */}
      <section
        aria-label="Talent categories"
        className="overflow-hidden border-b border-border bg-background py-14 md:py-20"
      >
        <div className="space-y-4 md:space-y-6">
          {CATEGORY_ROWS.map((row, r) => (
            <div
              key={row[0].label}
              className="tc-marquee overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
            >
              <div className="tc-shift w-max" data-dir={r ? "rev" : undefined}>
                <div
                  className="tc-marquee-track items-center"
                  data-dir={r ? "rev" : undefined}
                  style={{ "--dur": "70s" } as CSSProperties}
                >
                  {[0, 1].map((copy) => (
                    <div
                      key={copy}
                      aria-hidden={copy === 1 || undefined}
                      className="flex shrink-0 items-center gap-5 pr-5 font-display text-[clamp(2.75rem,7vw,6.75rem)] font-bold leading-none tracking-[-0.045em] md:gap-8 md:pr-8"
                    >
                      {row.map((category, i) => (
                        <Fragment key={category.label}>
                          <span
                            className={cn(
                              "whitespace-nowrap",
                              (i + r) % 2 === 1
                                ? "tc-outline"
                                : "text-foreground",
                            )}
                          >
                            {category.label}
                          </span>
                          <span
                            aria-hidden
                            className="relative inline-block h-[0.82em] w-[0.64em] shrink-0 overflow-hidden rounded-[6px] bg-surface-2"
                          >
                            <LandingMedia
                              id={category.mediaId}
                              variant="backdrop"
                              sizes="110px"
                            />
                          </span>
                        </Fragment>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Hyderabad field notes ───────────────────────────────────────── */}
      <section className="bg-background py-20 md:py-32">
        <div className="mx-auto w-full max-w-[1360px] px-6 sm:px-8 lg:px-12">
          <div className="mb-10 flex items-center gap-5 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
            <span>Field notes / Hyderabad</span>
            <span
              aria-hidden
              data-reveal="line"
              className="h-px flex-1 bg-border"
            />
            <span>04 frames</span>
          </div>

          <div className="grid grid-cols-1 items-end gap-6 sm:grid-cols-2 md:grid-cols-12 md:gap-8">
            {FIELD_FRAMES.map((frame, i) => (
              <figure
                key={frame.index}
                className={cn("group", frame.spanClass)}
              >
                <div
                  data-reveal="clip"
                  style={{ "--d": `${i * 140}ms` } as CSSProperties}
                  className="tc-parallax h-full w-full overflow-hidden rounded-[6px]"
                >
                  <LandingMedia
                    id={frame.mediaId}
                    aspectClassName="h-full w-full"
                    sizes="(max-width: 768px) 100vw, 40vw"
                    className="rounded-[6px]"
                  />
                </div>
                <figcaption className="mt-3 flex items-baseline justify-between gap-3 border-t border-border pt-2.5 font-mono text-[10px] font-semibold tracking-[0.1em] text-muted-foreground">
                  <span className="font-display text-2xl font-bold tracking-[-0.03em] text-accent-text">
                    {frame.index}
                  </span>
                  <span>{frame.label}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
