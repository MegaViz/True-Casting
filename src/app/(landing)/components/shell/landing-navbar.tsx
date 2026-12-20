"use client";

/**
 * Spotlight Marketing Navbar (MARKETING_BLUEPRINT §3.1):
 * - 6 flat top-level links: For talent, For companies, Brand Collabs, Casting Calls, Safety, Pricing
 * - Dynamic primary CTA: "Post free" on /companies and /pricing; "Create free profile" elsewhere
 * - Transparent over dark-hero routes, solid --bg with hairline border after 24px scroll
 * - 72px desktop / 64px mobile; 2px Premiere Red underline slides in on hover and marks the active route
 * - Slides away while scrolling down, returns on scroll up; a hairline shows page progress
 */
import { AnimatePresence, m } from "framer-motion";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/common/brand-logo";
import {
  BadgeCheck,
  ChevronRight,
  LayoutDashboard,
  Menu,
  X,
} from "@/components/ui/icons";
import { ModeToggle } from "@/components/ui/theme-toggle";
import { project } from "@/config/project";
import { homeFor, isStaffMember } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

const PRIMARY_LINKS: readonly { label: string; href: Route }[] = [
  { label: "For talent", href: "/talent" },
  { label: "For companies", href: "/companies" },
  { label: "Brand Collabs", href: "/brand-collabs" },
  { label: "Casting Calls", href: "/casting-calls" },
  { label: "Safety", href: "/safety" },
  { label: "Pricing", href: "/pricing" },
];

const MOBILE_EXTRA_LINKS: readonly { label: string; href: Route }[] = [
  { label: "Parents & guardians", href: "/guardians" },
  { label: "Features", href: "/features" },
  { label: "FAQ", href: "/faq" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Get the app", href: "/download" },
];

const DARK_HERO_ROUTES = new Set([
  "/talent",
  "/companies",
  "/casting-calls",
  "/safety",
]);

function NavbarWordmark({ forceDarkSurface }: { forceDarkSurface: boolean }) {
  return (
    <BrandLogo height={28} tone={forceDarkSurface ? "dark" : "auto"} eager />
  );
}

function MobileNavDrawer({
  dashboardHref,
  isAuthenticated,
  isLoading,
  primaryCtaLabel,
  primaryCtaHref,
  isRouteActive,
  onClose,
}: {
  dashboardHref: Route;
  isAuthenticated: boolean;
  isLoading: boolean;
  primaryCtaLabel: string;
  primaryCtaHref: Route;
  isRouteActive: (href: string) => boolean;
  onClose: () => void;
}) {
  const allLinks = [...PRIMARY_LINKS, ...MOBILE_EXTRA_LINKS];

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
      />
      <m.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col justify-between border-l border-border bg-background shadow-lg"
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-6">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
            <BadgeCheck className="h-4 w-4 text-accent" />
            {project.name}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground hover:bg-surface-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex-1 overflow-y-auto px-4 py-4"
        >
          <ul className="divide-y divide-border/50">
            {allLinks.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onClose}
                  className={cn(
                    "flex items-center justify-between px-2 py-3.5 text-base font-medium transition-colors",
                    isRouteActive(item.href)
                      ? "font-semibold text-accent-text"
                      : "text-foreground hover:text-accent-text",
                  )}
                >
                  <span>{item.label}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-2.5 border-t border-border p-6">
          {isAuthenticated && !isLoading ? (
            <Link
              href={dashboardHref}
              onClick={onClose}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent text-sm font-semibold text-accent-ink"
            >
              <LayoutDashboard className="h-4 w-4" />
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                href={primaryCtaHref}
                onClick={onClose}
                className="flex h-12 w-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-ink"
              >
                {primaryCtaLabel}
              </Link>
              <Link
                href={"/auth/signup?role=company" as Route}
                onClick={onClose}
                className="flex h-12 w-full items-center justify-center rounded-full border border-border-strong bg-surface text-sm font-semibold text-foreground"
              >
                Sign up as a company
              </Link>
              <Link
                href="/auth/sign-in"
                onClick={onClose}
                className="flex h-12 w-full items-center justify-center rounded-full border border-border-strong bg-surface text-sm font-semibold text-foreground"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </m.div>
    </div>
  );
}

function DesktopNavLinks({
  isRouteActive,
  lightInkOnHero,
}: {
  isRouteActive: (href: string) => boolean;
  lightInkOnHero: boolean;
}) {
  const linkCls = (active: boolean) =>
    cn(
      "relative inline-flex h-[72px] shrink-0 items-center px-2.5 xl:px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:origin-left after:bg-accent after:transition-transform after:duration-500 after:ease-out hover:after:scale-x-100",
      active ? "after:scale-x-100" : "after:scale-x-0",
      lightInkOnHero
        ? active
          ? "font-semibold text-white"
          : "text-white/80 hover:text-white"
        : active
          ? "font-semibold text-foreground"
          : "text-muted-foreground hover:text-foreground",
    );

  return (
    <nav
      aria-label="Main navigation"
      className="hidden items-center gap-0.5 xl:gap-1.5 lg:flex"
    >
      {PRIMARY_LINKS.map((item) => {
        const active = isRouteActive(item.href);
        return (
          <Link key={item.href} href={item.href} className={linkCls(active)}>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopActions({
  dashboardHref,
  isAuthenticated,
  isLoading,
  primaryCtaLabel,
  primaryCtaHref,
  lightInkOnHero,
}: {
  dashboardHref: Route;
  isAuthenticated: boolean;
  isLoading: boolean;
  primaryCtaLabel: string;
  primaryCtaHref: Route;
  lightInkOnHero: boolean;
}) {
  return (
    <div className="hidden items-center gap-2.5 lg:flex">
      <ModeToggle
        className={cn(
          "h-9 w-9 rounded-full",
          lightInkOnHero && "text-white hover:bg-white/10 hover:text-white",
        )}
      />
      {isAuthenticated && !isLoading ? (
        <Link
          href={dashboardHref}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold whitespace-nowrap text-accent-ink transition-all hover:bg-accent-hover"
        >
          <LayoutDashboard className="h-4 w-4" />
          Open dashboard
        </Link>
      ) : (
        <>
          <Link
            href={"/auth/signup?role=company" as Route}
            className={cn(
              "hidden h-10 shrink-0 items-center px-2.5 text-sm font-medium whitespace-nowrap transition-colors xl:inline-flex",
              lightInkOnHero
                ? "text-white/85 hover:text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Company sign up
          </Link>
          <Link
            href="/auth/sign-in"
            className={cn(
              "inline-flex h-10 shrink-0 items-center px-3 text-sm font-medium whitespace-nowrap transition-colors",
              lightInkOnHero
                ? "text-white/85 hover:text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Sign in
          </Link>
          <Link
            href={primaryCtaHref}
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-accent px-5 text-sm font-semibold whitespace-nowrap text-accent-ink shadow-[0_6px_18px_-8px_rgba(215,38,61,0.65)] transition-all hover:-translate-y-0.5 hover:bg-accent-hover"
          >
            {primaryCtaLabel}
          </Link>
        </>
      )}
    </div>
  );
}

export function LandingNavbar() {
  const { user, loading: isLoading } = useAuth();
  const member = user && !isStaffMember(user) ? user : null;
  const isAuthenticated = member !== null;
  const dashboardHref = (member ? homeFor(member) : "/auth/sign-in") as Route;
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [tucked, setTucked] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  const overDarkHero = !scrolled && DARK_HERO_ROUTES.has(pathname);
  const hasSplitHeroBar = !scrolled && pathname === "/";
  const isCompanySurface =
    pathname === "/companies" ||
    pathname.startsWith("/companies/") ||
    pathname === "/pricing" ||
    pathname.startsWith("/pricing/");
  const primaryCtaLabel = isCompanySurface
    ? "Post free"
    : "Create free profile";
  const primaryCtaHref = (
    isCompanySurface ? "/auth/signup?role=company" : "/auth/signup"
  ) as Route;

  // biome-ignore lint/correctness/useExhaustiveDependencies: close the mobile menu on every route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const scroller = document.getElementById("landing-scroll-container");
    let last = 0;
    const updateScroll = () => {
      const top = scroller ? scroller.scrollTop : window.scrollY;
      setScrolled(top > 24);
      // Tuck away while reading downwards; any upward scroll brings it back.
      if (Math.abs(top - last) > 6) {
        setTucked(top > last && top > 480);
        last = top;
      }
      const max = scroller
        ? scroller.scrollHeight - scroller.clientHeight
        : document.documentElement.scrollHeight - window.innerHeight;
      progressRef.current?.style.setProperty(
        "scale",
        `${max > 0 ? Math.min(1, top / max) : 0} 1`,
      );
    };
    updateScroll();

    const target = scroller ?? window;
    target.addEventListener("scroll", updateScroll, { passive: true });
    return () => target.removeEventListener("scroll", updateScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-[translate,background-color,border-color] duration-500 ease-out motion-reduce:transition-none",
          tucked && !mobileOpen && "-translate-y-full",
          scrolled
            ? "border-b border-border/80 bg-background/90 backdrop-blur-md"
            : hasSplitHeroBar
              ? "border-b border-border/70 bg-background/95 backdrop-blur-md"
              : "border-b border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex h-16 w-full max-w-[1360px] items-center justify-between gap-4 px-6 sm:px-8 md:h-[72px] lg:px-12">
          <Link
            href="/"
            aria-label={`${project.name} home`}
            className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <NavbarWordmark forceDarkSurface={overDarkHero} />
          </Link>

          <DesktopNavLinks
            isRouteActive={isRouteActive}
            lightInkOnHero={overDarkHero}
          />

          <DesktopActions
            dashboardHref={dashboardHref}
            isAuthenticated={isAuthenticated}
            isLoading={isLoading}
            primaryCtaLabel={primaryCtaLabel}
            primaryCtaHref={primaryCtaHref}
            lightInkOnHero={overDarkHero}
          />

          <div className="flex items-center gap-2 lg:hidden">
            <ModeToggle
              className={cn(
                "h-9 w-9 rounded-full",
                overDarkHero && "text-white hover:bg-white/10 hover:text-white",
              )}
            />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              className={cn(
                "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors",
                overDarkHero
                  ? "border-white/20 text-white hover:bg-white/10"
                  : "border-border text-foreground hover:bg-surface-2",
              )}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div
          ref={progressRef}
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-px origin-left bg-accent"
          style={{ scale: "0 1" }}
        />
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <MobileNavDrawer
            dashboardHref={dashboardHref}
            isAuthenticated={isAuthenticated}
            isLoading={isLoading}
            primaryCtaLabel={primaryCtaLabel}
            primaryCtaHref={primaryCtaHref}
            isRouteActive={isRouteActive}
            onClose={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
