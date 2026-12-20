import Link from "next/link";
import type React from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { ArrowLeft, Check } from "@/components/ui/icons";
import { ModeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

export interface OnboardingStep {
  id: string;
  label: string;
}

interface OnboardingLayoutProps {
  children: React.ReactNode;
  steps: readonly OnboardingStep[];
  /** Id of the active step; omit for a step-less screen (loading, submitted). */
  current?: string;
  onBack?: () => void;
  headerAction?: React.ReactNode;
  banner?: React.ReactNode;
}

/** Wizard shell: dark step list on the left, form on the right (no showcase carousel). */
export function OnboardingLayout({
  children,
  steps,
  current,
  onBack,
  headerAction,
  banner,
}: OnboardingLayoutProps) {
  const index = steps.findIndex((s) => s.id === current);
  return (
    <div className="min-h-screen bg-background text-foreground lg:grid lg:h-screen lg:grid-cols-[272px_minmax(0,1fr)] lg:overflow-hidden">
      <aside className="hidden flex-col gap-10 bg-[#111113] px-6 py-8 lg:flex">
        <Link
          href="/"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandLogo height={26} tone="dark" eager />
        </Link>
        <ol aria-label="Setup steps" className="space-y-1">
          {steps.map((step, i) => {
            const active = i === index;
            const done = index >= 0 && i < index;
            return (
              <li
                key={step.id}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-3 text-sm",
                  active ? "bg-white/[0.07] text-white" : "text-white/45",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    active
                      ? "border-brand bg-brand text-brand-foreground"
                      : done
                        ? "border-brand/50 text-brand"
                        : "border-white/20",
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className="min-w-0 leading-snug">{step.label}</span>
              </li>
            );
          })}
        </ol>
      </aside>

      <main className="flex min-h-screen flex-col overflow-y-auto lg:h-full lg:min-h-0">
        <header className="shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-10 lg:py-5">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-11 items-center lg:hidden"
              >
                <BrandLogo height={22} eager />
              </Link>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 max-sm:min-w-11"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {index >= 0 && (
                <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Setup step {index + 1} of {steps.length}
                </span>
              )}
              <ModeToggle />
              {headerAction}
            </div>
          </div>
          {index >= 0 && (
            <div className="h-0.5 bg-border">
              <div
                role="progressbar"
                aria-label="Setup progress"
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={index + 1}
                className="h-full bg-brand transition-all duration-300"
                style={{ width: `${((index + 1) / steps.length) * 100}%` }}
              />
            </div>
          )}
        </header>

        {banner && <div className="px-5 pt-3 sm:px-10">{banner}</div>}

        <div className="flex-1 px-5 py-8 sm:px-10 sm:py-12">
          <div className="mx-auto w-full max-w-[640px] min-w-0">{children}</div>
        </div>
      </main>
    </div>
  );
}
