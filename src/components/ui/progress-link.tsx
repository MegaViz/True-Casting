"use client";

/** Link family that drives the app's navigation progress bar during internal route changes. */
import type { Route } from "next";
import Link from "next/link";
import { forwardRef, type MouseEvent, type ReactNode } from "react";
import {
  type NavigationOptions,
  useNavigationProgress,
} from "@/lib/shared/hooks/use-navigation-progress";

export interface ProgressLinkProps {
  href: string;
  children: ReactNode;
  className?: string;

  // Navigation progress options
  progressOptions?: NavigationOptions;

  // Standard link props
  target?: string;
  rel?: string;
  title?: string;

  // Event handlers
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  onMouseEnter?: (event: MouseEvent<HTMLAnchorElement>) => void;
  onMouseLeave?: (event: MouseEvent<HTMLAnchorElement>) => void;

  // Accessibility
  "aria-label"?: string;
  "aria-describedby"?: string;
  role?: string;

  // Other HTML attributes
  id?: string;
  "data-testid"?: string;
}

/**
 * Enhanced Link component with integrated progress bar
 * Automatically shows progress bar during navigation with brand colors
 */
const ProgressLink = forwardRef<HTMLAnchorElement, ProgressLinkProps>(
  (
    {
      href,
      children,
      className,
      progressOptions = {},
      onClick,
      onMouseEnter,
      onMouseLeave,
      ...props
    },
    ref,
  ) => {
    const { navigate } = useNavigationProgress();

    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      // Call custom onClick handler if provided
      if (onClick) {
        onClick(event);
      }

      // Check if navigation should be prevented
      if (event.defaultPrevented) {
        return;
      }

      // Check for external links or special cases
      const isExternal = href.startsWith("http") || href.startsWith("//");
      const isMailto = href.startsWith("mailto:");
      const isTel = href.startsWith("tel:");
      const isHash = href.startsWith("#");
      const isNewTab = props.target === "_blank";

      // Don't intercept external links, mailto, tel, hash links, or new tab links
      if (isExternal || isMailto || isTel || isHash || isNewTab) {
        return;
      }

      // Prevent default navigation and use our progress-enabled navigation
      event.preventDefault();
      navigate(href, progressOptions);
    };

    return (
      <Link
        ref={ref}
        href={href as Route}
        className={className}
        onClick={handleClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        {...props}
      >
        {children}
      </Link>
    );
  },
);

ProgressLink.displayName = "ProgressLink";

// Convenience components for common use cases

/**
 * Quick navigation link with fast progress
 * Best for navigation within the same section
 */
const QuickLink = forwardRef<
  HTMLAnchorElement,
  Omit<ProgressLinkProps, "progressOptions">
>((props, ref) => (
  <ProgressLink
    ref={ref}
    {...props}
    progressOptions={{ speed: "fast", startDelay: 50 }}
  />
));

QuickLink.displayName = "QuickLink";

/**
 * Slow navigation link with extended progress
 * Best for navigation to heavy pages or different sections
 */
const SlowLink = forwardRef<
  HTMLAnchorElement,
  Omit<ProgressLinkProps, "progressOptions">
>((props, ref) => (
  <ProgressLink
    ref={ref}
    {...props}
    progressOptions={{ speed: "slow", minDuration: 500 }}
  />
));

SlowLink.displayName = "SlowLink";

/**
 * Silent navigation link without progress
 * Best for minor navigation that doesn't need visual feedback
 */
const SilentLink = forwardRef<
  HTMLAnchorElement,
  Omit<ProgressLinkProps, "progressOptions">
>((props, ref) => (
  <ProgressLink
    ref={ref}
    {...props}
    progressOptions={{ showProgress: false }}
  />
));

SilentLink.displayName = "SilentLink";

// Utility function to determine appropriate link type based on href
const getOptimalLinkType = (href: string): "quick" | "normal" | "slow" => {
  // Quick navigation for same-section links
  if (
    href.includes("/chat") ||
    href.includes("/tasks") ||
    href.includes("/projects")
  ) {
    return "quick";
  }

  // Slow navigation for heavy pages
  if (
    href.includes("/analytics") ||
    href.includes("/reports") ||
    href.includes("/settings")
  ) {
    return "slow";
  }

  // Normal navigation for everything else
  return "normal";
};

/**
 * Smart link that automatically chooses the best progress configuration
 * based on the destination URL
 */
export const SmartLink = forwardRef<
  HTMLAnchorElement,
  Omit<ProgressLinkProps, "progressOptions">
>(({ href, ...props }, ref) => {
  const linkType = getOptimalLinkType(href);

  const progressOptions: NavigationOptions = {
    speed:
      linkType === "quick" ? "fast" : linkType === "slow" ? "slow" : "normal",
    startDelay: linkType === "quick" ? 50 : 0,
    minDuration: linkType === "slow" ? 500 : 200,
  };

  return (
    <ProgressLink
      ref={ref}
      href={href as Route}
      progressOptions={progressOptions}
      {...props}
    />
  );
});

SmartLink.displayName = "SmartLink";
