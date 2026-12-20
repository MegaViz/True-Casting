"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type SlateTone =
  | "brand"
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent"
  | "teal";

const TONE_STYLES: Record<
  SlateTone,
  { dot: string; bar: string; ring: string; hover: string }
> = {
  brand: {
    dot: "bg-brand",
    bar: "bg-brand",
    ring: "border-brand/60 ring-2 ring-brand/12",
    hover: "hover:border-brand/45",
  },
  neutral: {
    dot: "bg-muted-foreground",
    bar: "bg-foreground/70",
    ring: "border-border-strong ring-2 ring-foreground/10",
    hover: "hover:border-border-strong",
  },
  info: {
    dot: "bg-sky-500",
    bar: "bg-sky-500",
    ring: "border-sky-500/60 ring-2 ring-sky-500/12",
    hover: "hover:border-sky-400/60",
  },
  success: {
    dot: "bg-emerald-500",
    bar: "bg-emerald-500",
    ring: "border-emerald-500/60 ring-2 ring-emerald-500/12",
    hover: "hover:border-emerald-400/60",
  },
  warning: {
    dot: "bg-amber-500",
    bar: "bg-amber-500",
    ring: "border-amber-500/60 ring-2 ring-amber-500/12",
    hover: "hover:border-amber-400/60",
  },
  danger: {
    dot: "bg-rose-500",
    bar: "bg-rose-500",
    ring: "border-rose-500/60 ring-2 ring-rose-500/12",
    hover: "hover:border-rose-400/60",
  },
  accent: {
    dot: "bg-accent",
    bar: "bg-accent",
    ring: "border-accent/60 ring-2 ring-accent/12",
    hover: "hover:border-accent/45",
  },
  teal: {
    dot: "bg-teal-500",
    bar: "bg-teal-500",
    ring: "border-teal-500/60 ring-2 ring-teal-500/12",
    hover: "hover:border-teal-400/60",
  },
};

const BAR_HEIGHTS = ["h-2", "h-3", "h-4", "h-5", "h-3.5"] as const;

function isZeroValue(value: ReactNode): boolean {
  if (typeof value === "number") return value === 0;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return (
      trimmed === "0" ||
      trimmed === "0%" ||
      trimmed === "₹0" ||
      trimmed === "—" ||
      trimmed === ""
    );
  }
  return false;
}

function computeLitBars(
  value: ReactNode,
  meterRatio: number | undefined,
  loading: boolean,
): number {
  if (loading) return 0;
  const zero = isZeroValue(value);
  if (meterRatio === undefined) return zero ? 0 : 3;
  if (zero || meterRatio <= 0) return 0;
  return Math.max(1, Math.min(5, Math.round(meterRatio * 5)));
}

export interface SlateStatCardProps {
  slate?: string;
  tag?: string;
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: SlateTone;
  icon?: ReactNode;
  active?: boolean;
  meterRatio?: number;
  loading?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * Clapperboard / broadcast slate KPI card used across talent, company, and
 * admin summary strips. Supports static display, link navigation, or active
 * filter button state.
 */
export function SlateStatCard({
  slate,
  tag,
  label,
  value,
  hint,
  tone = "brand",
  icon,
  active = false,
  meterRatio,
  loading = false,
  href,
  onClick,
  className,
}: SlateStatCardProps) {
  const style = TONE_STYLES[tone];
  const litBars = computeLitBars(value, meterRatio, loading);
  const interactive = Boolean(href || onClick);

  const containerClass = cn(
    "group relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left transition-colors duration-200 ease-out",
    interactive &&
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    active ? style.ring : cn("border-border", interactive && style.hover),
    className,
  );

  const content = (
    <>
      {/* Clapperboard top slate bar */}
      <div
        className={cn(
          "flex w-full flex-wrap items-center justify-between gap-x-1.5 gap-y-1 border-b px-2.5 py-2 transition-colors duration-200 sm:px-3.5",
          active
            ? "border-white/10 bg-[#111114] text-white"
            : "border-border/80 bg-surface-raised/80 text-muted-foreground group-hover:bg-surface-raised",
        )}
      >
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em] whitespace-nowrap sm:tracking-[0.16em]">
          {slate ?? "SLATE"}
        </span>
        <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.04em] sm:gap-1.5 sm:tracking-[0.12em]">
          <span
            className={cn(
              "h-1.5 w-1.5 shrink-0 rounded-full transition-transform duration-200 group-hover:scale-125",
              style.dot,
              active && "ring-2 ring-white/20",
            )}
            aria-hidden
          />
          {tag && <span className="whitespace-nowrap">{tag}</span>}
          {icon && <span className="inline-flex items-center">{icon}</span>}
        </span>
      </div>

      {/* Card body: metric + 5-bar broadcast signal meter */}
      <div className="flex flex-1 items-end justify-between gap-3 px-3.5 py-3.5">
        <div className="min-w-0">
          {loading ? (
            <Skeleton className="h-8 w-16" />
          ) : (
            <p className="font-display text-3xl font-bold leading-none tracking-tight text-foreground tabular-nums">
              {value}
            </p>
          )}
          <p className="mt-1.5 truncate text-xs font-semibold text-foreground">
            {label}
          </p>
          {hint && (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {hint}
            </p>
          )}
        </div>

        {/* 5-bar broadcast audio/signal level meter */}
        <div className="flex h-6 shrink-0 items-end gap-1 pb-0.5" aria-hidden>
          {BAR_HEIGHTS.map((hClass, idx) => (
            <span
              key={hClass + idx}
              className={cn(
                "w-1 rounded-full transition-all duration-300",
                hClass,
                idx < litBars
                  ? style.bar
                  : "bg-border group-hover:bg-muted-foreground/30",
              )}
            />
          ))}
        </div>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={containerClass}>
        {content}
      </button>
    );
  }

  if (href) {
    return (
      <Link href={href as Route} className={containerClass}>
        {content}
      </Link>
    );
  }

  return <div className={containerClass}>{content}</div>;
}
