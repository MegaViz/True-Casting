"use client";

/**
 * Shared split-screen auth & onboarding layout:
 * - Left column (lg+): Velvet Night editorial carousel with auto-switching
 *   photography, motivational copy for creators and casting teams, pause on
 *   hover/focus, dot indicators, keyboard controls, and reduced-motion support.
 * - Right column: Clean warm-ivory / velvet-dark form canvas with header and footer.
 */
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import * as React from "react";
import { BrandLogo } from "@/components/common/brand-logo";
import { RouteTransition } from "@/components/common/page-transition";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Lock,
  ShieldCheck,
} from "@/components/ui/icons";
import { ModeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

interface ShowcaseSlide {
  src: string;
  alt: string;
  eyebrow: string;
  headline: string;
  highlight: string;
  description: string;
}

const MEMBER_SLIDES: readonly ShowcaseSlide[] = [
  {
    src: "/images/landing/companies/01-casting-session.webp",
    alt: "An actor auditioning on set in front of casting directors and a reference monitor in Hyderabad",
    eyebrow: "One profile · Two careers",
    headline: "Build the right team for every",
    highlight: "story.",
    description:
      "Verified brands, agencies, and production houses post casting calls and creator collabs with clear expectations.",
  },
  {
    src: "/images/landing/home/02-rooftop-creator.webp",
    alt: "A digital creator filming lifestyle content on a golden-hour rooftop",
    eyebrow: "For creators & influencers",
    headline: "Turn your creative voice into real",
    highlight: "collabs.",
    description:
      "Apply directly to D2C campaigns and regional brand briefs with transparent deliverables, rates, and zero middlemen.",
  },
  {
    src: "/images/landing/home/01-hero-talent.webp",
    alt: "Performer preparing under warm studio spotlight before a camera test",
    eyebrow: "Casting calls · Film & OTT",
    headline: "Step into auditions built on fit, not",
    highlight: "guesswork.",
    description:
      "One portfolio powers acting, modeling, voice, and production crew applications across Telugu, Hindi, and English.",
  },
  {
    src: "/images/landing/home/04-reviewing-headshots.webp",
    alt: "Casting director reviewing talent portfolios and lookbooks on set",
    eyebrow: "For brands & casting teams",
    headline: "Shortlist verified talent faster with",
    highlight: "confidence.",
    description:
      "Filter by screen age, languages, skills, and location—and unlock direct chat only when you are ready to work together.",
  },
  {
    src: "/images/landing/safety/01-backstage-performer.webp",
    alt: "Performer backstage in a safe, professionally managed production studio",
    eyebrow: "Trust & safety first",
    headline: "Verified companies. Masked contacts until",
    highlight: "booking.",
    description:
      "Every business and talent ID is manually reviewed, with guardian consent for minors and built-in chat protection.",
  },
];

const STAFF_SLIDES: readonly ShowcaseSlide[] = [
  {
    src: "/images/landing/home/08-hyderabad-film-crew.webp",
    alt: "Film production crew setting up cameras and lighting on location in Hyderabad",
    eyebrow: "Operations · Trust · Growth",
    headline: "The control room for every true",
    highlight: "opportunity.",
    description:
      "Review company credentials, verify talent KYC and guardian consents, and keep the marketplace safe and responsive.",
  },
  {
    src: "/images/landing/home/04-reviewing-headshots.webp",
    alt: "Casting team reviewing verified talent submissions",
    eyebrow: "SLA & moderation",
    headline: "Keep every brief verified within",
    highlight: "24 hours.",
    description:
      "Audit-logged document reviews, priority minor-safety queues, and transparent moderation workflows in one place.",
  },
];

const SLIDE_INTERVAL_MS = 5500;

interface AuthLayoutProps {
  children: React.ReactNode;
  showHomeLink?: boolean;
  showSignInLink?: boolean;
  showSignUpLink?: boolean;
  progressStep?: number;
  totalSteps?: number;
  enableTopGradient?: boolean;
  customFooter?: React.ReactNode;
  hideDefaultNav?: boolean;
  hideDefaultFooter?: boolean;
  wide?: boolean;
  showcaseVariant?: "member" | "staff";
  headerAction?: React.ReactNode;
  banner?: React.ReactNode;
}

function AuthShowcase({
  variant = "member",
  showLegalNotice = true,
}: {
  variant?: "member" | "staff";
  showLegalNotice?: boolean;
}) {
  const slides = variant === "staff" ? STAFF_SLIDES : MEMBER_SLIDES;
  const reduceMotion = useReducedMotion() ?? false;
  const [index, setIndex] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    if (reduceMotion || paused || slides.length <= 1) return;
    const id = setInterval(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, SLIDE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [paused, reduceMotion, slides.length]);

  const slide = slides[index] ?? slides[0];
  const goTo = (next: number) =>
    setIndex((next + slides.length) % slides.length);

  return (
    <aside
      aria-label="True Casting showcase"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      className="auth-showcase relative hidden h-full max-h-screen overflow-hidden select-none lg:flex lg:flex-col"
    >
      {/* Background crossfade photography */}
      <div className="pointer-events-none absolute inset-0">
        <AnimatePresence mode="sync" initial={false}>
          <m.div
            key={slide.src}
            initial={
              reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 1.03 }
            }
            animate={{ opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }
            }
            className="absolute inset-0"
          >
            <Image
              src={slide.src}
              alt={slide.alt}
              fill
              preload={index === 0}
              sizes="(min-width: 1280px) 48vw, (min-width: 1024px) 50vw, 100vw"
              className="object-cover object-center opacity-55"
            />
          </m.div>
        </AnimatePresence>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0b0910]/85 via-[#0b0910]/45 to-[#0b0910]/95"
        />
      </div>

      <div className="auth-showcase-inner relative z-10 justify-between">
        {/* Top brand mark */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="font-display text-lg font-extrabold tracking-tight">
              <span className="text-[#ff4d67]">TRUE</span>{" "}
              <span className="text-white">CASTING</span>
            </span>
            {variant === "staff" && (
              <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/90">
                Admin
              </span>
            )}
          </Link>
        </div>

        {/* Center-bottom editorial headline + controls */}
        <div className="mt-auto space-y-6">
          <div className="min-h-[168px]">
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={slide.eyebrow}
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { duration: 0.35, ease: [0.22, 1, 0.36, 1] }
                }
                className="space-y-3"
              >
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--spotlight)]">
                  <span
                    aria-hidden
                    className="h-px w-4 bg-[var(--spotlight)]"
                  />
                  {slide.eyebrow}
                </p>
                <h2 className="font-display text-[clamp(2rem,2.7vw,2.75rem)] font-bold leading-[1.08] tracking-[-0.025em] text-[#f7f3ef] text-balance">
                  {slide.headline}{" "}
                  <em className="font-bold not-italic text-[var(--spotlight)]">
                    {slide.highlight}
                  </em>
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-[#d9d0de]">
                  {slide.description}
                </p>
              </m.div>
            </AnimatePresence>
          </div>

          {/* Carousel dot indicators + arrow controls */}
          {slides.length > 1 && (
            <div className="flex items-center justify-between gap-4">
              <div
                className="flex items-center gap-2"
                role="tablist"
                aria-label="Showcase slides"
              >
                {slides.map((item, i) => {
                  const active = i === index;
                  return (
                    <button
                      key={item.src}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Slide ${i + 1} of ${slides.length}: ${item.eyebrow}`}
                      onClick={() => goTo(i)}
                      className={cn(
                        "h-2 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                        active
                          ? "w-7 bg-[var(--spotlight)]"
                          : "w-2 bg-white/35 hover:bg-white/60",
                      )}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => goTo(index - 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white/85 backdrop-blur-md transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => goTo(index + 1)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white/85 backdrop-blur-md transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Trust bar + legal notice */}
          <div className="auth-showcase-footer space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#cfc6d4]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--spotlight)]"
                />
                Verified companies
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-[var(--spotlight)]"
                />
                Contacts masked until booking
              </span>
            </div>
            {showLegalNotice && (
              <p className="text-[11px] leading-relaxed text-[#b8aebf]">
                By continuing, you agree to our{" "}
                <Link
                  href="/terms"
                  className="text-[#f7f3ef] underline decoration-white/30 underline-offset-2 transition-colors hover:decoration-white"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  className="text-[#f7f3ef] underline decoration-white/30 underline-offset-2 transition-colors hover:decoration-white"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

function AuthHeaderAction({
  progressStep,
  totalSteps,
  showSignUpLink,
  showSignInLink,
  showHomeLink,
  headerAction,
}: Pick<
  AuthLayoutProps,
  | "progressStep"
  | "totalSteps"
  | "showSignUpLink"
  | "showSignInLink"
  | "showHomeLink"
  | "headerAction"
>) {
  if (headerAction) return <>{headerAction}</>;
  if (progressStep && totalSteps) {
    return (
      <span className="rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-medium text-muted-foreground">
        Step{" "}
        <span className="font-semibold text-foreground">{progressStep}</span> of{" "}
        {totalSteps}
      </span>
    );
  }
  if (showSignUpLink) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/auth/signup?role=company"
          className="hidden rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-raised hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
        >
          Company sign up
        </Link>
        <Link
          href="/auth/signup"
          className="rounded-md border border-border-strong bg-surface/90 px-3.5 py-1.5 text-sm font-medium text-foreground shadow-xs transition-colors duration-150 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Sign up
        </Link>
      </div>
    );
  }
  if (showSignInLink) {
    return (
      <Link
        href="/auth/sign-in"
        className="rounded-md border border-border-strong bg-surface/90 px-3.5 py-1.5 text-sm font-medium text-foreground shadow-xs transition-colors duration-150 hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Sign in
      </Link>
    );
  }
  if (showHomeLink) {
    return (
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="h-4 w-4" /> Home
      </Link>
    );
  }
  return null;
}

function AuthDefaultFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        "mt-6 border-t border-border/80 pt-5 text-[length:var(--font-size-helper)] leading-relaxed text-muted-foreground",
        className,
      )}
    >
      <p>
        By continuing, you agree to our{" "}
        <Link
          href="/terms"
          className="inline-flex min-h-11 items-center text-foreground underline decoration-border-strong underline-offset-2 transition-colors hover:decoration-foreground sm:min-h-0"
        >
          Terms
        </Link>{" "}
        and{" "}
        <Link
          href="/privacy"
          className="inline-flex min-h-11 items-center text-foreground underline decoration-border-strong underline-offset-2 transition-colors hover:decoration-foreground sm:min-h-0"
        >
          Privacy Policy
        </Link>
        .
      </p>
    </footer>
  );
}

export function AuthLayout({
  children,
  showHomeLink = true,
  showSignInLink = false,
  showSignUpLink = false,
  progressStep,
  totalSteps,
  enableTopGradient = false,
  customFooter,
  hideDefaultNav = false,
  hideDefaultFooter = false,
  wide = false,
  showcaseVariant = "member",
  headerAction,
  banner,
}: AuthLayoutProps) {
  const isWideForm = wide || progressStep === 2;
  const showAccountSwitch =
    !hideDefaultNav && (showSignUpLink || showSignInLink);

  return (
    <div className="auth-shell min-h-screen overflow-x-hidden bg-background p-0 text-foreground transition-colors duration-200 lg:h-screen lg:max-h-screen lg:overflow-hidden">
      <div className="grid min-h-screen overflow-hidden bg-background lg:h-full lg:max-h-full lg:min-h-0 lg:grid-cols-[minmax(420px,0.96fr)_minmax(0,1.04fr)] xl:grid-cols-[minmax(480px,0.95fr)_minmax(0,1.05fr)]">
        {/* Left: Editorial Carousel Panel */}
        <AuthShowcase
          variant={showcaseVariant}
          showLegalNotice={!hideDefaultFooter && !customFooter}
        />

        {/* Right: Form Canvas */}
        <main
          className={cn(
            "auth-form-canvas relative flex min-h-screen flex-col overflow-y-auto bg-background text-foreground lg:h-full lg:min-h-0",
            enableTopGradient && "auth-form-canvas-warm",
          )}
        >
          <header className="relative z-10 flex shrink-0 items-center justify-between border-b border-border/50 px-5 py-4 sm:px-9 sm:py-5">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
              >
                <BrandLogo height={24} eager />
              </Link>
              {showHomeLink && (
                <Link
                  href="/"
                  className="hidden items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:inline-flex"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to website
                </Link>
              )}
            </div>
            <div className="flex items-center gap-2.5 text-xs sm:gap-3 sm:text-sm">
              <ModeToggle />
              <AuthHeaderAction
                progressStep={progressStep}
                totalSteps={totalSteps}
                showSignUpLink={showSignUpLink}
                showSignInLink={showSignInLink}
                showHomeLink={false}
                headerAction={headerAction}
              />
            </div>
          </header>

          {banner && (
            <div className="relative z-10 px-5 pt-3 sm:px-9">{banner}</div>
          )}

          <div className="relative z-10 my-auto flex flex-1 items-center justify-center px-5 py-8 sm:px-10 sm:py-10">
            <div
              className={cn(
                "w-full",
                isWideForm
                  ? "max-w-[600px]"
                  : "max-w-[var(--auth-form-max-width)]",
              )}
            >
              {children && <RouteTransition>{children}</RouteTransition>}

              {showAccountSwitch && (
                <div className="mt-6 text-sm text-muted-foreground">
                  {showSignUpLink ? (
                    <p>
                      Don&apos;t have an account?{" "}
                      <Link
                        href="/auth/signup"
                        className="font-semibold text-foreground underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-foreground"
                      >
                        Create a free account
                      </Link>{" "}
                      or{" "}
                      <Link
                        href="/auth/signup?role=company"
                        className="font-semibold text-foreground underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-foreground"
                      >
                        sign up as a company
                      </Link>
                    </p>
                  ) : (
                    <p>
                      Already have an account?{" "}
                      <Link
                        href="/auth/sign-in"
                        className="font-semibold text-foreground underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-foreground"
                      >
                        Sign in
                      </Link>
                    </p>
                  )}
                </div>
              )}

              {customFooter ? (
                customFooter
              ) : !hideDefaultFooter ? (
                <AuthDefaultFooter className="lg:hidden" />
              ) : null}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
