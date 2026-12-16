"use client";

import * as React from "react";
import { BrandLogo } from "@/components/shared/brand-logo";
import { cn } from "@/lib/utils";

/**
 * LinearLoader: the single full-screen workspace loading screen.
 *
 * Mirrors the app shell (sidebar strip + inset rounded panel) with one blinking
 * brand mark and a status line that changes as loading progresses. Uses theme
 * tokens only, so light and dark both work. Every boot-time surface (sign-in
 * hand-off, org/session gating, landing route fallback) renders this same
 * component so the transition looks like one continuous screen.
 *
 * Usage:
 *   <LinearLoader />
 *   <LinearLoader message="Verifying your session" />
 */

const BOOT_MESSAGES = [
  "Preparing your workspace",
  "Loading your workspace",
  "Syncing your tasks",
  "Almost there",
] as const;

const MESSAGE_INTERVAL_MS = 1800;

// Module-level clock: remounting the loader on the next route keeps the
// message progression instead of restarting it.
let bootStartedAt: number | null = null;

function currentMessageIndex(): number {
  if (bootStartedAt === null) bootStartedAt = Date.now();
  const elapsed = Date.now() - bootStartedAt;
  return Math.min(
    Math.floor(elapsed / MESSAGE_INTERVAL_MS),
    BOOT_MESSAGES.length - 1,
  );
}

const LEGACY_MESSAGES = new Set([
  "Setting up your environment, please wait.",
  "Loading workspace",
  "Loading...",
]);

export interface LinearLoaderProps
  extends React.HTMLAttributes<HTMLDivElement> {
  /** Fixed status text. Omit to cycle through the default workspace messages. */
  message?: string;
  /**
   * Fill only the surrounding panel (shell stays visible) instead of covering
   * the whole screen. Shows the blinking logo alone unless `message` is given.
   */
  inline?: boolean;
}

export const LinearLoader = React.forwardRef<HTMLDivElement, LinearLoaderProps>(
  ({ className, message, inline = false, ...props }, ref) => {
    const fixed = message && !LEGACY_MESSAGES.has(message) ? message : null;
    const [index, setIndex] = React.useState(0);

    React.useEffect(() => {
      if (fixed || inline) return;
      setIndex(currentMessageIndex());
      const id = window.setInterval(
        () => setIndex(currentMessageIndex()),
        MESSAGE_INTERVAL_MS / 2,
      );
      return () => window.clearInterval(id);
    }, [fixed, inline]);

    const text = fixed ?? (inline ? null : BOOT_MESSAGES[index]);

    const content = (
      <>
        <BrandLogo
          mark
          height={48}
          alt=""
          eager
          className="motion-safe:animate-[logo-blink_1.6s_ease-in-out_infinite]"
        />
        {text && (
          <p
            key={text}
            className="mt-5 text-sm font-medium text-muted-foreground motion-safe:animate-fade-in"
          >
            {text}
          </p>
        )}
      </>
    );

    if (inline) {
      return (
        <div
          ref={ref}
          className={cn(
            "flex h-full min-h-[50vh] flex-1 flex-col items-center justify-center",
            className,
          )}
          role="status"
          aria-label={text ?? "Loading"}
          aria-live="polite"
          {...props}
        >
          {content}
        </div>
      );
    }

    return (
      <div
        ref={ref}
        className={cn("fixed inset-0 z-[9999] bg-sidebar", className)}
        role="status"
        aria-label={text ?? "Loading"}
        aria-live="polite"
        {...props}
      >
        <div className="absolute inset-0 flex md:left-60 md:p-2">
          <div className="flex flex-1 flex-col items-center justify-center border-sidebar-border bg-background md:rounded-lg md:border">
            {content}
          </div>
        </div>
      </div>
    );
  },
);
LinearLoader.displayName = "LinearLoader";
