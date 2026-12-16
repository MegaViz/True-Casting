/**
 * @fileoverview Top-of-viewport route navigation progress bar integrating NProgress with brand gradients and reduced-motion support.
 */

"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import NProgress from "nprogress";
import "./route-progress.css";

// Configure NProgress with flotick brand colors and settings
NProgress.configure({
  minimum: 0.3,
  easing: "ease",
  speed: 500,
  showSpinner: false,
  trickleSpeed: 200,
});

/** Global progress bar listener triggering NProgress on Next.js route updates. */
function isInternalNavClick(event: MouseEvent): boolean {
  const isModified =
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey;
  if (isModified) return false;

  const anchor = (event.target as Element | null)?.closest("a[href]");
  const href = anchor?.getAttribute("href");
  if (!anchor || !href) return false;

  const isIgnoredScheme =
    href.startsWith("#") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:");
  if (
    isIgnoredScheme ||
    anchor.getAttribute("target") === "_blank" ||
    anchor.hasAttribute("download")
  ) {
    return false;
  }

  try {
    const target = new URL(href, window.location.href);
    if (target.origin !== window.location.origin) return false;
    return (
      target.pathname !== window.location.pathname ||
      target.search !== window.location.search
    );
  } catch {
    return false;
  }
}

export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname/searchParams are the trigger: finish the bar on every navigation
  useEffect(() => {
    // Complete any in-flight progress bar once the new route settles
    const timer = setTimeout(() => {
      NProgress.done();
    }, 80);

    return () => {
      clearTimeout(timer);
      NProgress.done();
    };
  }, [pathname, searchParams]);

  // Trigger progress immediately on internal link clicks and browser navigation events
  useEffect(() => {
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    const begin = () => {
      NProgress.start();
      if (safetyTimer) clearTimeout(safetyTimer);
      safetyTimer = setTimeout(() => NProgress.done(), 8000);
    };

    const handleClick = (event: MouseEvent) => {
      if (isInternalNavClick(event)) begin();
    };

    const handleStart = () => begin();
    const handleComplete = () => {
      if (safetyTimer) clearTimeout(safetyTimer);
      NProgress.done();
    };

    document.addEventListener("click", handleClick, true);
    window.addEventListener("beforeunload", handleStart);
    window.addEventListener("load", handleComplete);
    window.addEventListener("popstate", handleStart);

    return () => {
      if (safetyTimer) clearTimeout(safetyTimer);
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("beforeunload", handleStart);
      window.removeEventListener("load", handleComplete);
      window.removeEventListener("popstate", handleStart);
    };
  }, []);

  // This component doesn't render anything visible
  return null;
}

// Utility functions for manual progress control
export const startProgress = () => {
  NProgress.start();
};

export const completeProgress = () => {
  NProgress.done();
};

// Configuration for different progress scenarios
export const ProgressConfig = {
  // Fast navigation (internal routes)
  fast: {
    minimum: 0.2,
    speed: 300,
    trickleSpeed: 100,
  },
  // Normal navigation
  normal: {
    minimum: 0.3,
    speed: 500,
    trickleSpeed: 200,
  },
  // Slow navigation (external links, heavy pages)
  slow: {
    minimum: 0.1,
    speed: 800,
    trickleSpeed: 400,
  },
};

// Apply different configurations
export const configureProgress = (config: keyof typeof ProgressConfig) => {
  NProgress.configure(ProgressConfig[config]);
};

// Reset to default configuration
export const resetProgressConfig = () => {
  NProgress.configure({
    minimum: 0.3,
    easing: "ease",
    speed: 500,
    showSpinner: false,
    trickleSpeed: 200,
  });
};
