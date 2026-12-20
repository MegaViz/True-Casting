"use client";

/**
 * Home S6 — How it works (MARKETING_BLUEPRINT §2 S6):
 * AudienceSwitch ("For talent" / "For companies") + interactive 4-step StepTimeline
 * paired with a sticky PhoneMockup that swaps screen per active step.
 */
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useState } from "react";
import {
  AudienceSwitch,
  PrimaryLink,
  Section,
  SectionHeader,
  StepTimeline,
  type TimelineStep,
} from "@/app/(landing)/components/marketing-kit";
import {
  ProductScreen,
  type ProductUiId,
} from "@/app/(landing)/components/product-mockups";
import { ArrowRight } from "@/components/ui/icons";

type AudienceTab = "talent" | "companies";

const STEPS_BY_AUDIENCE: Record<
  AudienceTab,
  readonly (TimelineStep & { ui: ProductUiId })[]
> = {
  talent: [
    {
      title: "Create your profile",
      description:
        "Add your photos, categories and languages. Creators add platforms and sample reels; actors and crew add look, photos and showreel.",
      ui: "UI-HOME-03",
    },
    {
      title: "Get verified",
      description:
        "Complete your ID check (Aadhaar or PAN plus a selfie), reviewed by our team before you can apply.",
      ui: "UI-HOME-04",
    },
    {
      title: "Apply",
      description:
        "Your profile attaches automatically. Add your quote, a short pitch, and an audition video if the role asks for one.",
      ui: "UI-HOME-05",
    },
    {
      title: "Track and get selected",
      description:
        "See every status change from Applied to Selected. When a company opens a chat, agree your terms in writing.",
      ui: "UI-HOME-06",
    },
  ],
  companies: [
    {
      title: "Sign up and get verified",
      description:
        "Confirm your mobile number, work email and business proof, reviewed by our team before you can post.",
      ui: "UI-HOME-07",
    },
    {
      title: "Post an opportunity",
      description:
        "Three steps: basics, requirements and budget. Every opportunity is reviewed by a person before it goes live.",
      ui: "UI-HOME-08",
    },
    {
      title: "Review applicants free",
      description:
        "Compare profiles, reels, audition videos, quotes and pitches for free, or search talent yourself.",
      ui: "UI-HOME-09",
    },
    {
      title: "Spend credits to chat",
      description:
        "Start a chat with someone you want to hire, agree the amount, deliverables and dates, and mark them selected.",
      ui: "UI-HOME-10",
    },
  ],
};

export function HowItWorksSection() {
  const [audience, setAudience] = useState<AudienceTab>("talent");
  const [stepIndex, setStepIndex] = useState(0);
  const reduce = useReducedMotion() ?? false;

  const currentSteps = STEPS_BY_AUDIENCE[audience];
  const activeStep = currentSteps[stepIndex] ?? currentSteps[0];

  const handleAudienceChange = (next: AudienceTab) => {
    setAudience(next);
    setStepIndex(0);
  };

  return (
    <Section
      id="how-it-works"
      className="border-t border-border/60 bg-surface-raised/35"
    >
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <SectionHeader
          eyebrow="How it works"
          title='From profile to "You’re selected" in four steps.'
          className="mb-0 md:mb-0"
        />
        <AudienceSwitch
          value={audience}
          onChange={handleAudienceChange}
          options={[
            { value: "talent", label: "For talent" },
            { value: "companies", label: "For companies" },
          ]}
        />
      </div>

      <AnimatePresence initial={false} mode="wait">
        <m.div
          key={audience}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="mt-14 grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-14"
        >
          <div className="space-y-8 lg:col-span-6">
            <StepTimeline
              steps={currentSteps}
              activeIndex={stepIndex}
              onSelectStep={setStepIndex}
            />
            <div className="pt-2">
              <PrimaryLink href="/auth/signup">
                {audience === "talent"
                  ? "Create your free profile"
                  : "Post an opportunity free"}
                <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
            </div>
          </div>

          <div
            data-reveal="scale"
            className="lg:col-span-6 lg:sticky lg:top-28"
          >
            <AnimatePresence initial={false} mode="wait">
              <m.div
                key={activeStep.ui}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <ProductScreen id={activeStep.ui} />
              </m.div>
            </AnimatePresence>
          </div>
        </m.div>
      </AnimatePresence>
    </Section>
  );
}
