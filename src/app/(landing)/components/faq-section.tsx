/**
 * Shared FAQ accordion used on /, /talent, /companies, /brand-collabs,
 * /casting-calls, /pricing, /guardians, /features, and /faq.
 * Sticky editorial header left; single-open accessible accordion right.
 * Answers open smoothly where the browser animates <details> (landing.css `.tc-faq`).
 */
import Link from "next/link";
import {
  DisplayHeading,
  Eyebrow,
  type MarketingHref,
} from "@/app/(landing)/components/marketing-kit";
import type { FAQItem } from "@/app/(landing)/utils/schema-generator";
import { ArrowRight, ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface FAQSectionProps {
  faqs: readonly FAQItem[];
  eyebrow?: string;
  title?: string;
  description?: string;
  seeAllLink?: { label: string; href: MarketingHref };
  className?: string;
}

export function FAQSection({
  faqs,
  eyebrow,
  title = "Questions, answered.",
  description,
  seeAllLink,
  className = "",
}: FAQSectionProps) {
  return (
    <section className={cn("py-24 md:py-36", className)}>
      <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left: Sticky Editorial Header */}
          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-28">
              {eyebrow ? <Eyebrow className="mb-5">{eyebrow}</Eyebrow> : null}
              <DisplayHeading as="h2" size="md">
                {title}
              </DisplayHeading>
              {description ? (
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                  {description}
                </p>
              ) : null}
              {seeAllLink ? (
                <div className="mt-6">
                  <Link
                    href={seeAllLink.href}
                    className="tc-btn inline-flex items-center gap-2 text-sm font-semibold text-accent-text transition-colors hover:text-accent"
                  >
                    <span className="tc-link">{seeAllLink.label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <p className="mt-6 text-sm text-muted-foreground">
                  Can&apos;t find what you&apos;re looking for?{" "}
                  <Link
                    href="/contact"
                    className="font-medium text-foreground underline underline-offset-4 hover:text-accent-text"
                  >
                    Write to us
                  </Link>
                </p>
              )}
            </div>
          </div>

          {/* Right: Accordion */}
          <div className="lg:col-span-8">
            <div
              data-reveal="stagger"
              className="tc-faq divide-y divide-border/80 border-y border-border/80"
            >
              {faqs.map((faq, index) => (
                <details
                  key={faq.question}
                  name="page-faq"
                  open={index === 0}
                  className="group"
                >
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-7 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    <span className="flex items-baseline gap-4 pr-4 text-base font-semibold leading-relaxed text-foreground transition-colors group-hover:text-accent-text md:text-lg">
                      <span className="w-6 shrink-0 font-mono text-xs font-semibold text-accent-text tabular-nums">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>{faq.question}</span>
                    </span>
                    <span
                      aria-hidden
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-[background-color,border-color,color,rotate] duration-500 group-hover:border-border-strong group-open:rotate-180 group-open:border-accent group-open:bg-accent group-open:text-accent-ink"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </span>
                  </summary>
                  <p className="pb-7 pl-10 pr-12 text-base leading-[1.65] text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
