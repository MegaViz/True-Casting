"use client";

/**
 * Shared LegalLayout for /privacy, /terms, /cookies, and /community-guidelines (§11.7):
 * - Hero with H1, Last updated date, and one-line summary
 * - Sticky desktop TOC / collapsible mobile TOC bound to #landing-scroll-container
 * - 720px max prose width at 17px readable body copy
 */
import { m, useScroll, useSpring } from "framer-motion";
import type { Route } from "next";
import type React from "react";
import { useEffect, useState } from "react";
import {
  DisplayHeading,
  Eyebrow,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { SupportMenu } from "@/app/(landing)/components/support-menu";
import { ChevronDown } from "@/components/ui/icons";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

interface LegalLayoutProps {
  children: React.ReactNode;
  path: Route;
  title: string;
  lastUpdated: string;
  summary?: string;
  eyebrow?: string;
}

export function LegalLayout({
  children,
  path,
  title,
  lastUpdated,
  summary,
  eyebrow = "Legal",
}: Readonly<LegalLayoutProps>) {
  const [activeSection, setActiveSection] = useState<string>("");
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [headings, setHeadings] = useState<
    { id: string; text: string; level: number }[]
  >([]);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setScrollEl(document.getElementById("landing-scroll-container"));
  }, []);

  const { scrollYProgress } = useScroll(
    scrollEl ? { container: { current: scrollEl } } : undefined,
  );
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    const elements = Array.from(
      document.querySelectorAll("article h2, article h3"),
    );
    const headingData = elements
      .map((elem) => ({
        id: elem.id,
        text: elem.textContent || "",
        level: Number(elem.tagName.charAt(1)),
      }))
      .filter((h) => h.id && h.text);

    setHeadings(headingData);
    if (headingData[0]) {
      setActiveSection(headingData[0].id);
    }

    const scroller = document.getElementById("landing-scroll-container");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { root: scroller ?? null, rootMargin: "-120px 0px -65% 0px" },
    );

    for (const elem of elements) {
      observer.observe(elem);
    }

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    id: string,
  ) => {
    e.preventDefault();
    setMobileTocOpen(false);
    const element = document.getElementById(id);
    if (!element) return;
    const scroller = document.getElementById("landing-scroll-container");
    if (scroller) {
      const containerTop = scroller.getBoundingClientRect().top;
      const elemTop = element.getBoundingClientRect().top;
      const targetTop = scroller.scrollTop + (elemTop - containerTop) - 108;
      scroller.scrollTo({ top: targetTop, behavior: "smooth" });
    } else {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="relative bg-background text-foreground">
      <m.div
        className="fixed left-0 right-0 top-0 z-50 h-0.5 origin-left bg-accent"
        style={{ scaleX }}
      />

      {/* Hero header */}
      <section className="tc-stage border-b border-border/60 pb-12 pt-28 md:pb-16 md:pt-36">
        <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
          <Breadcrumbs items={[{ name: title, url: path }]} className="mb-8" />
          <Eyebrow className="mb-4">{eyebrow}</Eyebrow>
          <DisplayHeading size="lg">{title}</DisplayHeading>
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span>
              Last updated:{" "}
              <strong className="font-semibold text-foreground">
                {lastUpdated}
              </strong>
            </span>
          </div>
          {summary ? (
            <p className="mt-4 max-w-2xl text-lg leading-[1.55] text-muted-foreground">
              {summary}
            </p>
          ) : null}
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1200px] px-6 py-12 sm:px-8 md:py-20 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Desktop Sticky TOC + Support */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-28 space-y-8">
              <div>
                <p className="mb-3 text-xs font-semibold text-muted-foreground">
                  On this page
                </p>
                <nav className="space-y-0.5 border-l border-border">
                  {headings.map((heading) => (
                    <a
                      key={heading.id}
                      href={`#${heading.id}`}
                      onClick={(e) => scrollToSection(e, heading.id)}
                      className={cn(
                        "block py-1.5 pl-4 text-sm transition-colors",
                        activeSection === heading.id
                          ? "-ml-px border-l-2 border-accent font-semibold text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      style={{
                        paddingLeft:
                          heading.level === 3 ? "1.75rem" : undefined,
                      }}
                    >
                      {heading.text}
                    </a>
                  ))}
                </nav>
              </div>

              <div className="border-t border-border pt-6">
                <p className="text-xs text-muted-foreground">
                  Questions?{" "}
                  <SupportMenu
                    align="start"
                    categories={["general", "account", "billing", "other"]}
                  >
                    <button
                      type="button"
                      className="font-medium text-foreground underline underline-offset-4 transition-colors hover:text-accent-text"
                    >
                      {project.supportEmail}
                    </button>
                  </SupportMenu>
                </p>
              </div>
            </div>
          </aside>

          {/* Collapsible Mobile TOC + Prose Content */}
          <div className="lg:col-span-9">
            {headings.length > 0 ? (
              <div className="mb-8 rounded-[20px] border border-border bg-card lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((prev) => !prev)}
                  aria-expanded={mobileTocOpen}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-foreground"
                >
                  <span>On this page</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-muted-foreground transition-transform",
                      mobileTocOpen && "rotate-180",
                    )}
                  />
                </button>
                {mobileTocOpen ? (
                  <nav className="space-y-1 border-t border-border px-5 py-3">
                    {headings.map((heading) => (
                      <a
                        key={heading.id}
                        href={`#${heading.id}`}
                        onClick={(e) => scrollToSection(e, heading.id)}
                        className="block py-1.5 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {heading.text}
                      </a>
                    ))}
                  </nav>
                ) : null}
              </div>
            ) : null}

            <article
              className="max-w-[720px] text-[17px] leading-[1.68] text-muted-foreground
              [&_h2]:mt-12 [&_h2]:mb-4 [&_h2]:scroll-mt-28 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-foreground
              [&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:scroll-mt-28 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-foreground
              [&_p]:mb-5 [&_ul]:mb-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6
              [&_strong]:font-semibold [&_strong]:text-foreground
              [&_a]:text-accent-text [&_a]:underline [&_a]:underline-offset-4"
            >
              {children}
            </article>
          </div>
        </div>
      </div>
    </div>
  );
}
