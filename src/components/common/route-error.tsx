"use client";

/**
 * RouteError shared fallback UI for Next.js route-segment error boundaries.
 *
 * Each `error.tsx` wraps this component. Inside a layout shell (e.g. LandingShell),
 * the surrounding navigation stays mounted and `reset()` retries the failed segment
 * without a full page reload.
 */

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorReference } from "@/components/common/error-reference";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  Home,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from "@/components/ui/icons";
import { project } from "@/config/project";
import { cn } from "@/lib/utils";

export interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  /** Short label for the area that failed, e.g. "Tasks". */
  title?: string;
  /** Show a "Go home" link in addition to "Try again". */
  showHome?: boolean;
  /** Render full-viewport standalone layout (e.g. auth routes without navbar/footer). */
  fullScreen?: boolean;
  /** Render inside a shell with a fixed top navbar (e.g. landing marketing layout). */
  inShell?: boolean;
}

type ErrorKind = "offline" | "auth" | "timeout" | "generic";

interface ErrorCopy {
  kind: ErrorKind;
  badge: string;
  title: string;
  description: string;
  suggestion: string;
}

/** Maps a thrown error to plain-language copy; the raw message is never shown. */
function describeError(error: Error, area?: string): ErrorCopy {
  const message = `${error?.name ?? ""} ${error?.message ?? ""}`.toLowerCase();
  const offline =
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    /failed to fetch|networkerror|network error|load failed/.test(message);
  if (offline) {
    return {
      kind: "offline",
      badge: "Connection issue",
      title: "You appear to be offline",
      description:
        "We could not reach the server. Check your internet connection and try again.",
      suggestion: "This page will work again as soon as you are back online.",
    };
  }
  if (/unauthori[sz]ed|forbidden|401|403/.test(message)) {
    return {
      kind: "auth",
      badge: "Access issue",
      title: "You do not have access to this",
      description:
        "Your session may have expired, or your account cannot open this page.",
      suggestion: "Sign in again, or ask an admin to review your access.",
    };
  }
  if (/timeout|timed out/.test(message)) {
    return {
      kind: "timeout",
      badge: "Taking too long",
      title: "This took longer than expected",
      description:
        "The request timed out before the page could finish loading.",
      suggestion: "Trying again usually works. If not, wait a minute.",
    };
  }
  return {
    kind: "generic",
    badge: "Display issue",
    title: area ? `Couldn't load ${area}` : "Something didn't load right",
    description:
      "A piece of this page ran into an unexpected problem while rendering.",
    suggestion:
      "A quick refresh almost always clears this up. If it keeps happening, share the reference below with support.",
  };
}

const helpfulLinks = [
  { name: "Homepage", description: "Back to the start.", href: "/" },
  {
    name: "For companies",
    description: "Post roles and review talent.",
    href: "/companies",
  },
  {
    name: "FAQ",
    description: "Answers for talent and companies.",
    href: "/faq",
  },
  {
    name: "Contact",
    description: "Get in touch with support.",
    href: "/contact",
  },
] as const;

function StatusIcon({ kind }: { kind: ErrorKind }) {
  switch (kind) {
    case "offline":
      return <WifiOff className="h-3.5 w-3.5 text-(--spotlight)" />;
    case "auth":
      return <ShieldAlert className="h-3.5 w-3.5 text-accent-text" />;
    case "timeout":
      return <Clock className="h-3.5 w-3.5 text-(--spotlight)" />;
    default:
      return <AlertCircle className="h-3.5 w-3.5 text-accent-text" />;
  }
}

export function RouteError({
  error,
  reset,
  title,
  showHome = false,
  fullScreen = false,
  inShell = false,
}: RouteErrorProps) {
  const [copied, setCopied] = useState(false);
  const info = describeError(error, title);
  const reference = error?.digest;

  useEffect(() => {
    // biome-ignore lint/suspicious/noConsole: Error boundary needs to log React errors
    console.error(`[route-error]${title ? ` ${title}:` : ""}`, error);
  }, [error, title]);

  const handleCopyError = useCallback(() => {
    try {
      const report = [
        `${project.name} error report`,
        `Issue: ${info.title}`,
        reference ? `Reference: ${reference}` : "",
        `Page: ${window.location.pathname}`,
        `Time: ${new Date().toISOString()}`,
      ]
        .filter(Boolean)
        .join("\n");
      void navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard can be blocked; the reference stays selectable for manual copy.
      setCopied(false);
    }
  }, [info.title, reference]);

  const handleRetry = useCallback(() => {
    if (info.kind === "offline") {
      window.location.reload();
    } else {
      reset();
    }
  }, [info.kind, reset]);

  return (
    <section
      className={cn(
        "tc-stage relative flex w-full items-center justify-center overflow-x-clip px-6 text-foreground sm:px-8 lg:px-12",
        inShell
          ? "flex-1 pb-20 pt-28 md:pb-28 md:pt-36"
          : fullScreen
            ? "min-h-dvh py-16 md:py-24"
            : "min-h-[75vh] py-14",
      )}
    >
      <div aria-hidden className="tc-grain-layer" />

      <div className="relative z-10 mx-auto w-full max-w-[1160px]">
        {fullScreen && !inShell ? (
          <div className="mb-10">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-sm font-semibold text-foreground transition-opacity hover:opacity-80"
            >
              <Image
                src={project.logos.light}
                alt={project.name}
                width={22}
                height={22}
                className="block dark:hidden"
              />
              <Image
                src={project.logos.dark}
                alt={project.name}
                width={22}
                height={22}
                className="hidden dark:block"
              />
              <span className="font-display text-base font-bold tracking-tight">
                {project.name}
              </span>
            </Link>
          </div>
        ) : null}

        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left: Diagnosis & recovery actions */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/85 px-3.5 py-1.5 text-xs font-semibold text-foreground backdrop-blur-xs">
              <StatusIcon kind={info.kind} />
              <span>{info.badge}</span>
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-3xl font-bold leading-[1.06] tracking-[-0.03em] text-balance text-foreground sm:text-4xl lg:text-5xl">
                {info.title}
              </h1>
              <p className="max-w-[48ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
                {info.description}
              </p>
              <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground/85">
                {info.suggestion}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {info.kind === "auth" ? (
                <Link
                  href="/auth/sign-in"
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-accent px-7 text-sm font-semibold text-accent-ink shadow-[0_10px_28px_-12px_rgba(215,38,61,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-hover active:scale-[0.985]"
                >
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-accent px-7 text-sm font-semibold text-accent-ink shadow-[0_10px_28px_-12px_rgba(215,38,61,0.55)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent-hover active:scale-[0.985]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>
                    {info.kind === "offline" ? "Reload page" : "Try again"}
                  </span>
                </button>
              )}

              {showHome ? (
                <Link
                  href="/"
                  className="inline-flex h-12 items-center gap-2 rounded-full border border-border-strong bg-surface/85 px-6 text-sm font-semibold text-foreground transition-colors hover:border-foreground/30 hover:bg-surface-2"
                >
                  <Home className="h-4 w-4 text-muted-foreground" />
                  <span>Go home</span>
                </Link>
              ) : null}
            </div>

            {/* Support details bar */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/70 pt-5">
              <ErrorReference reference={reference} />

              <button
                type="button"
                onClick={handleCopyError}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface-2"
                title="Copies a short summary with your reference number to share with support"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Copied details
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Copy error details</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Framed Spotlight navigation panel */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-[20px] border border-border bg-card/90 backdrop-blur-xs">
              <div className="flex items-center justify-between border-b border-border/80 bg-surface-raised/60 px-6 py-4">
                <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Where to next
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Image
                    src={project.logos.light}
                    alt=""
                    width={14}
                    height={14}
                    className="block dark:hidden"
                  />
                  <Image
                    src={project.logos.dark}
                    alt=""
                    width={14}
                    height={14}
                    className="hidden dark:block"
                  />
                  <span>{project.name}</span>
                </span>
              </div>

              <div className="divide-y divide-border/70">
                {helpfulLinks.map((link) => (
                  <Link
                    key={link.name}
                    href={link.href}
                    className="group flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-surface-raised/60"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-semibold text-foreground transition-colors group-hover:text-accent-text">
                        {link.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {link.description}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-foreground" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
