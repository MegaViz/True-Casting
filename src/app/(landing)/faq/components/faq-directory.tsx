"use client";

/**
 * Searchable, categorized FAQ directory for /faq (§11.4).
 */
import { useEffect, useMemo, useState } from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  DisplayHeading,
  Eyebrow,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import {
  categorizedFaqData,
  FAQ_CATEGORIES,
  type FaqCategory,
} from "@/app/(landing)/content/faq-data";
import {
  Building2,
  ChevronDown,
  Coins,
  HelpCircle,
  Layers,
  Mail,
  Search,
  Shield,
  ShieldCheck,
  Users,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { TabBar } from "@/components/ui/tab-bar";
import { project } from "@/config/project";

const FAQ_CATEGORY_ICONS: Record<"All" | FaqCategory, React.ReactNode> = {
  All: <Layers className="h-4 w-4" aria-hidden />,
  General: <HelpCircle className="h-4 w-4" aria-hidden />,
  Talent: <Users className="h-4 w-4" aria-hidden />,
  Companies: <Building2 className="h-4 w-4" aria-hidden />,
  Credits: <Coins className="h-4 w-4" aria-hidden />,
  Safety: <Shield className="h-4 w-4" aria-hidden />,
  Minors: <ShieldCheck className="h-4 w-4" aria-hidden />,
};

const HASH_TO_CATEGORY: Record<string, FaqCategory> = {
  "#talent": "Talent",
  "#companies": "Companies",
  "#credits": "Credits",
  "#safety": "Safety",
  "#guardians": "Minors",
};

export function FaqDirectory() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"All" | FaqCategory>(
    "All",
  );
  useEffect(() => {
    const syncFromHash = () => {
      const matched = HASH_TO_CATEGORY[window.location.hash.toLowerCase()];
      if (matched) setActiveCategory(matched);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredFaqs = useMemo(() => {
    return categorizedFaqData.filter((item) => {
      const matchesCategory =
        activeCategory === "All" || item.category === activeCategory;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      return (
        item.question.toLowerCase().includes(normalizedQuery) ||
        item.answer.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeCategory, normalizedQuery]);

  return (
    <>
      <section className="tc-stage border-b border-border/60 pb-14 pt-28 md:pb-20 md:pt-36">
        <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
          <Breadcrumbs
            items={[{ name: "FAQ", url: "/faq" }]}
            className="mb-8"
          />
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              <Eyebrow>FAQ</Eyebrow>
              <DisplayHeading size="lg">
                Frequently asked questions
              </DisplayHeading>
              <p className="max-w-xl text-lg leading-[1.55] text-muted-foreground md:text-xl">
                Answers for talent, companies and guardians. Can&apos;t find
                yours? Write to us.
              </p>
              <p className="text-xs text-muted-foreground">
                Last updated: November 28, 2026
              </p>

              <div className="relative max-w-lg pt-2">
                <Search className="pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 pt-0.5 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search questions (e.g. credits, verification, minors)"
                  aria-label="Search frequently asked questions"
                  className="h-12 rounded-full border-border-strong bg-card pl-11 pr-4 text-sm"
                />
              </div>
            </div>

            <div className="mx-auto w-full max-w-[200px] lg:col-span-4">
              <LandingMedia id="IMG-FAQ-01" sizes="200px" />
            </div>
          </div>
        </div>
      </section>

      <section className="py-14 md:py-24">
        <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
          {/* Category tabs */}
          <div className="mb-10">
            <TabBar
              label="FAQ categories"
              value={activeCategory}
              onChange={setActiveCategory}
              size="lg"
              items={(["All", ...FAQ_CATEGORIES] as const).map((category) => ({
                value: category,
                label: category,
                icon: FAQ_CATEGORY_ICONS[category],
              }))}
            />
          </div>

          {filteredFaqs.length === 0 ? (
            <div className="rounded-[20px] border border-border bg-card p-10 text-center">
              <p className="text-base font-semibold text-foreground">
                No questions matched &ldquo;{query}&rdquo;.
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Try another keyword or clear your filter to browse all answers.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveCategory("All");
                }}
                className="mt-5 inline-flex h-10 items-center rounded-full border border-border-strong px-5 text-sm font-semibold text-foreground hover:bg-surface-2"
              >
                Reset search
              </button>
            </div>
          ) : (
            <div className="divide-y divide-border/80 border-y border-border/80">
              {filteredFaqs.map((faq, index) => (
                <details
                  key={faq.id}
                  name="faq-directory"
                  open={index === 0}
                  className="group"
                >
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-6 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="space-y-1 pr-4">
                      <span className="block text-xs font-semibold text-accent-text">
                        {faq.category}
                      </span>
                      <span className="block text-base font-semibold leading-relaxed text-foreground transition-colors group-hover:text-accent-text md:text-lg">
                        {faq.question}
                      </span>
                    </span>
                    <ChevronDown
                      aria-hidden
                      className="mt-2 h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 group-open:text-accent"
                    />
                  </summary>
                  <p className="max-w-3xl pb-6 text-base leading-[1.6] text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          )}

          {/* Still need help? */}
          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-[24px] border border-border bg-card p-8 md:flex-row md:items-center md:p-10">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                Still need help?
              </h2>
              <p className="mt-2 text-base text-muted-foreground">
                Write to{" "}
                <a
                  href={`mailto:${project.supportEmail}`}
                  className="font-semibold text-accent-text underline underline-offset-4"
                >
                  {project.supportEmail}
                </a>
                .
              </p>
            </div>
            <a
              href={`mailto:${project.supportEmail}`}
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-accent px-7 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
            >
              <Mail className="h-4 w-4" />
              Email support
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
