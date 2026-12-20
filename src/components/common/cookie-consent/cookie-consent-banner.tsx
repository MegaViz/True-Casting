"use client";

/**
 * Floating cookie-consent banner (bottom-right) plus the preferences dialog.
 * The choice is persisted by the cookie-consent provider; the dialog reopens
 * from the `openCookiePreferences` / `openCookieBanner` / `openCookieConsent`
 * window events.
 */

import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CookiePreferencesDialog } from "@/components/common/cookie-consent/cookie-preferences-dialog";
import { X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { useCookieConsent } from "@/providers/cookie-consent-provider";

const legalLinkClass =
  "font-semibold text-foreground underline underline-offset-4 decoration-zinc-400/70 dark:decoration-zinc-500/70 hover:decoration-foreground transition-colors";

export function CookieConsentBanner() {
  const {
    hasUserConsented,
    isLoading,
    acceptAll,
    rejectAll,
    openDialog,
    isDialogOpen,
  } = useCookieConsent();

  const [isVisible, setIsVisible] = useState(false);

  const shouldShowBanner = !hasUserConsented && !isLoading;

  useEffect(() => {
    if (shouldShowBanner) {
      // Non-blocking delay so the banner never competes with LCP/TBT.
      const timer = setTimeout(() => setIsVisible(true), 1200);
      return () => clearTimeout(timer);
    }
    setIsVisible(false);
  }, [shouldShowBanner]);

  return (
    <>
      {/* 1. Initial consent banner */}
      <AnimatePresence>
        {isVisible && shouldShowBanner && !isDialogOpen && (
          <m.aside
            role="region"
            aria-label="Cookie consent banner"
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
            className="fixed bottom-4 left-4 right-4 z-[45] max-w-md sm:bottom-6 sm:left-auto sm:right-6 sm:w-full sm:max-w-[490px] print:hidden"
          >
            <div
              className={cn(
                "relative overflow-hidden rounded-xl p-5 sm:p-6",
                "border border-border bg-card/95 text-foreground",
                "shadow-[0_16px_50px_-10px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)]",
              )}
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-zinc-400/20 to-transparent dark:via-zinc-500/20" />

              <button
                type="button"
                onClick={rejectAll}
                className={cn(
                  "absolute right-3.5 top-3.5 sm:right-4 sm:top-4",
                  "rounded-full p-1.5 text-zinc-400 dark:text-zinc-500",
                  "hover:bg-zinc-100 hover:text-foreground dark:hover:bg-zinc-800/80",
                  "transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                )}
                aria-label="Reject and dismiss cookie notice"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="pr-6">
                <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 sm:text-[13px]">
                  Essential cookies keep the site working and stay on. Optional
                  cookies help with performance and advertising accept, reject,
                  or manage them. Learn more in our{" "}
                  <Link
                    href="/cookies"
                    prefetch={false}
                    className={legalLinkClass}
                  >
                    Cookie Policy
                  </Link>
                  ,{" "}
                  <Link
                    href="/privacy"
                    prefetch={false}
                    className={legalLinkClass}
                  >
                    Privacy Policy
                  </Link>
                  , and{" "}
                  <Link
                    href="/terms"
                    prefetch={false}
                    className={legalLinkClass}
                  >
                    Terms of Service
                  </Link>
                  .
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={openDialog}
                  className={cn(
                    "rounded-full px-4 py-2 text-xs font-medium transition-all duration-200 sm:text-sm",
                    "border border-zinc-300 dark:border-zinc-700/80",
                    "bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/80",
                    "text-zinc-800 dark:text-zinc-200",
                    "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  )}
                >
                  Cookies Settings
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={rejectAll}
                    className={cn(
                      "rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-200 sm:px-4 sm:text-sm",
                      "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200",
                      "border border-zinc-300 dark:border-transparent",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    )}
                  >
                    Reject All
                  </button>

                  <button
                    type="button"
                    onClick={acceptAll}
                    className={cn(
                      "rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-200 sm:px-4 sm:text-sm",
                      "bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200",
                      "shadow-sm dark:shadow-[0_2px_12px_rgba(255,255,255,0.12)]",
                      "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    )}
                  >
                    Accept All Cookies
                  </button>
                </div>
              </div>
            </div>
          </m.aside>
        )}
      </AnimatePresence>

      {/* 2. Detailed preferences dialog (also opened from the footer) */}
      <CookiePreferencesDialog />
    </>
  );
}
