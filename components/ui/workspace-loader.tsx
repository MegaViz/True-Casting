"use client";

import { useEffect, useId, useState } from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

export type WorkspaceLoaderSurface = "default" | "talent" | "company" | "admin";

interface LoadingStep {
  title: string;
  desc: string;
}

const SURFACE_STEPS: Record<WorkspaceLoaderSurface, readonly LoadingStep[]> = {
  default: [
    {
      title: `Preparing ${project.name}`,
      desc: "Verifying your session and account status.",
    },
    {
      title: "Connecting live updates",
      desc: "Syncing real-time messages, alerts, and activity.",
    },
    {
      title: "Opening your studio",
      desc: "Loading your profile, opportunities, and preferences.",
    },
    {
      title: "Almost ready",
      desc: "Finalizing permissions and workspace layout.",
    },
  ],
  talent: [
    {
      title: "Setting up your talent studio",
      desc: "Checking your profile and onboarding progress.",
    },
    {
      title: "Connecting live updates",
      desc: "Syncing casting calls, brand collabs, and messages.",
    },
    {
      title: "Loading your portfolio",
      desc: "Preparing applications, rates, and saved opportunities.",
    },
    {
      title: "Almost ready",
      desc: "Stepping onto the stage.",
    },
  ],
  company: [
    {
      title: "Opening your company portal",
      desc: "Verifying workspace access and team session.",
    },
    {
      title: "Syncing talent & listings",
      desc: "Preparing your casting calls, shortlists, and inbox.",
    },
    {
      title: "Connecting live updates",
      desc: "Establishing real-time applicant and chat alerts.",
    },
    {
      title: "Almost ready",
      desc: "Finalizing studio permissions and billing state.",
    },
  ],
  admin: [
    {
      title: "Opening operations console",
      desc: "Verifying staff session and role permissions.",
    },
    {
      title: "Loading moderation queues",
      desc: "Preparing verifications, listings, and safety tools.",
    },
    {
      title: "Connecting live telemetry",
      desc: "Syncing audit activity and review status.",
    },
    {
      title: "Almost ready",
      desc: "Finalizing security context.",
    },
  ],
};

const STEP_INTERVAL_MS = 2200;

export interface WorkspaceLoaderProps {
  onComplete?: () => void;
  surface?: WorkspaceLoaderSurface;
  title?: string;
  description?: string;
  className?: string;
}

export function WorkspaceLoader({
  onComplete,
  surface = "default",
  title,
  description,
  className,
}: WorkspaceLoaderProps) {
  const gradientId = useId();
  const [stepIndex, setStepIndex] = useState(0);
  const steps = SURFACE_STEPS[surface];

  useEffect(() => {
    if (!onComplete) return;
    const timer = window.setTimeout(onComplete, 1200);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  useEffect(() => {
    if (title) return;
    const interval = window.setInterval(() => {
      setStepIndex((prev) => (prev + 1) % steps.length);
    }, STEP_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [steps.length, title]);

  const currentStep = steps[stepIndex % steps.length];
  const displayTitle = title ?? currentStep.title;
  const displayDesc = description ?? currentStep.desc;

  return (
    <div
      className={cn(
        "tc-stage flex min-h-dvh w-full items-center justify-center overflow-hidden px-6 py-12 text-foreground selection:bg-transparent",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={displayTitle}
    >
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        {/* Cinematic Spotlight Aperture */}
        <div
          className="relative flex h-24 w-24 items-center justify-center"
          aria-hidden="true"
        >
          {/* Camera viewfinder corner brackets */}
          <div className="tc-loader-brackets pointer-events-none absolute inset-0">
            <span className="absolute top-0 left-0 h-3 w-3 rounded-tl-[3px] border-t-[1.5px] border-l-[1.5px] border-foreground/30" />
            <span className="absolute top-0 right-0 h-3 w-3 rounded-tr-[3px] border-t-[1.5px] border-r-[1.5px] border-foreground/30" />
            <span className="absolute bottom-0 left-0 h-3 w-3 rounded-bl-[3px] border-b-[1.5px] border-l-[1.5px] border-foreground/30" />
            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-br-[3px] border-b-[1.5px] border-r-[1.5px] border-foreground/30" />
            {/* Live cue tally dot */}
            <span
              className="tc-loader-tally absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: "var(--accent)" }}
            />
          </div>

          {/* Orbital spotlight sweep ring */}
          <svg
            className="tc-loader-orbit pointer-events-none absolute h-[74px] w-[74px]"
            viewBox="0 0 74 74"
            fill="none"
          >
            <defs>
              <linearGradient
                id={gradientId}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="var(--accent)" />
                <stop offset="65%" stopColor="var(--spotlight)" />
                <stop
                  offset="100%"
                  stopColor="var(--spotlight)"
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            <circle
              cx="37"
              cy="37"
              r="34"
              stroke="var(--border)"
              strokeWidth="1.25"
              opacity="0.7"
            />
            <circle
              cx="37"
              cy="37"
              r="34"
              stroke={`url(#${gradientId})`}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeDasharray="68 146"
            />
          </svg>

          {/* Brand mark centered inside the aperture */}
          <div className="relative flex items-center justify-center">
            <BrandLogo mark height={42} alt="" eager />
          </div>
        </div>

        {/* Optical focus-pull status copy */}
        <div className="mt-7 flex min-h-[68px] flex-col items-center justify-center space-y-1.5">
          <p
            key={`title-${displayTitle}`}
            className="tc-loader-focus-pull font-display text-[1.75rem] font-bold leading-[1.15] tracking-[-0.025em] text-foreground"
          >
            {displayTitle}
          </p>
          <p
            key={`desc-${displayDesc}`}
            className="tc-loader-focus-pull max-w-[34ch] text-sm leading-relaxed text-muted-foreground [animation-delay:70ms]"
          >
            {displayDesc}
          </p>
        </div>

        {/* Indeterminate spotlight beam */}
        <div
          className="relative mt-6 h-[2px] w-40 overflow-hidden rounded-full bg-border/80"
          aria-hidden="true"
        >
          <div
            className="tc-loader-beam h-full w-16 rounded-full"
            style={{ background: "var(--brand-gradient-90)" }}
          />
        </div>
      </div>
    </div>
  );
}
