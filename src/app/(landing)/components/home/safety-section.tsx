/**
 * Home S7 — Trust & Safety velvet band ("Good work starts with a safe set."):
 * - Left: Editorial headline, set photography frame with caption strip, link to /safety
 * - Right: 6 numbered safety rules that stagger in; rows light up on hover
 */
import Link from "next/link";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  Section,
  SectionHeader,
} from "@/app/(landing)/components/marketing-kit";
import { ArrowRight, Check } from "@/components/ui/icons";

const SAFETY_CHECKLIST = [
  {
    num: "01",
    title: "Business & production verification",
    detail: "Every company submits business proof before posting anything.",
  },
  {
    num: "02",
    title: "ID-verified talent",
    detail:
      "Aadhaar or PAN plus a selfie reviewed by our team before applying.",
  },
  {
    num: "03",
    title: "Guardian consent for child artists",
    detail:
      "Minor accounts are owned by a parent or guardian with routed chats.",
  },
  {
    num: "04",
    title: "Scene disclosures up front",
    detail:
      "Content and scene expectations are stated clearly before you apply.",
  },
  {
    num: "05",
    title: "Report, block & chat safety",
    detail:
      "Phone numbers stay masked until selected; abusive messages are flagged automatically.",
  },
  {
    num: "06",
    title: "#ad & ASCI reminders",
    detail: "Sponsored creator collaborations carry clear #ad disclosures.",
  },
] as const;

export function SafetySection() {
  return (
    <Section id="safety" velvet>
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="space-y-8 lg:col-span-5">
          <SectionHeader
            eyebrow="Trust & safety"
            title={
              <>
                Good work starts with a{" "}
                <span className="text-(--spotlight)">safe set.</span>
              </>
            }
            onDark
            className="mb-0 md:mb-0"
          />

          <figure className="overflow-hidden rounded-[12px] border border-white/15 bg-white/[0.04]">
            <div data-reveal="clip" className="tc-parallax overflow-hidden">
              <LandingMedia
                id="IMG-HOME-06"
                sizes="(max-width: 1024px) 100vw, 440px"
                className="rounded-none"
              />
            </div>
            <figcaption className="flex items-center justify-between border-t border-white/12 bg-[#0B0910] px-4 py-2.5 font-mono text-[10px] font-semibold tracking-[0.07em] text-[#F7F3EF]/80">
              <span>VERIFIED SET · HYD</span>
              <span>EVERYONE KNOWS THE BRIEF</span>
            </figcaption>
          </figure>

          <div>
            <Link
              href="/safety"
              className="tc-btn inline-flex items-center gap-2 text-sm font-semibold text-(--spotlight) transition-colors hover:text-white"
            >
              <span className="tc-link">How we keep you safe</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <ol
            data-reveal="stagger"
            className="divide-y divide-white/15 border-y border-white/15"
          >
            {SAFETY_CHECKLIST.map((item) => (
              <li
                key={item.num}
                className="group flex items-start justify-between gap-4 py-6 transition-colors duration-300 hover:bg-white/[0.03] md:py-7"
              >
                <div className="flex items-start gap-6">
                  <span className="font-display text-3xl font-bold leading-none tracking-[-0.04em] text-[#F7F3EF]/25 tabular-nums transition-colors duration-300 group-hover:text-[#FF5C70] md:text-4xl">
                    {item.num}
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-[#F7F3EF] md:text-xl">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#F7F3EF]/70">
                      {item.detail}
                    </p>
                  </div>
                </div>
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-[#FF5C70] transition-transform duration-500 group-hover:scale-125"
                  aria-hidden
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
