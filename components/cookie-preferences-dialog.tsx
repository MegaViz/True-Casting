"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCookieConsent } from "@/components/providers/cookie-consent-provider";
import { ChevronRight, X } from "@/components/ui/icons";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type CategoryKey = "essential" | "targeting" | "functional" | "performance";

const CATEGORIES: {
  key: CategoryKey;
  title: string;
  description: string;
}[] = [
  {
    key: "essential",
    title: "Strictly Necessary Cookies",
    description:
      "These cookies are essential for the website to function properly and cannot be disabled in our systems. They handle core security measures, user authentication, session validation, and store your privacy preferences.",
  },
  {
    key: "targeting",
    title: "Targeting Cookies",
    description:
      "These cookies may be set by our marketing and advertising partners to build a profile of your interests and deliver relevant campaigns across external platforms. They uniquely identify your browser and device without storing direct personal data.",
  },
  {
    key: "functional",
    title: "Functional Cookies",
    description:
      "These cookies enable enhanced functionality and personalization, such as remembering your appearance theme (light or dark mode), localized language choices, and custom workspace layouts.",
  },
  {
    key: "performance",
    title: "Performance Cookies",
    description:
      "These cookies allow us to count site visits and analyze user journey flows to measure and optimize website performance, page loading speed, and feature utility. All gathered data is anonymized.",
  },
];

const legalLinkClass =
  "font-medium text-foreground underline underline-offset-4 decoration-zinc-400 dark:decoration-zinc-600 hover:decoration-foreground transition-colors";

const outlineButtonClass = cn(
  "rounded-full px-4 py-2 text-xs font-medium transition-all duration-200 sm:text-sm",
  "border border-zinc-300 dark:border-zinc-700/80",
  "bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/80",
  "text-zinc-800 dark:text-zinc-200",
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
);

export function CookiePreferencesDialog() {
  const {
    consent,
    isDialogOpen,
    closeDialog,
    acceptAll,
    rejectAll,
    updateConsent,
  } = useCookieConsent();

  const [targeting, setTargeting] = useState(false);
  const [functional, setFunctional] = useState(false);
  const [performance, setPerformance] = useState(false);
  const [expanded, setExpanded] = useState<
    Partial<Record<CategoryKey, boolean>>
  >({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const scrollable = el.scrollHeight > el.clientHeight + 2;
    setCanScrollUp(el.scrollTop > 8);
    setCanScrollDown(
      scrollable && el.scrollTop + el.clientHeight < el.scrollHeight - 8,
    );
  }, []);

  // Sync toggles with the stored choice each time the dialog opens.
  useEffect(() => {
    if (!isDialogOpen) return;
    setTargeting(consent?.marketing ?? false);
    setFunctional(consent?.functional ?? false);
    setPerformance(consent?.analytics ?? false);
  }, [isDialogOpen, consent]);

  // Re-measure when sections expand/collapse or the dialog opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: expanded is the trigger: re-measure when a section opens or closes
  useEffect(() => {
    if (!isDialogOpen) return;
    const t1 = setTimeout(checkScroll, 50);
    const t2 = setTimeout(checkScroll, 250);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isDialogOpen, expanded, checkScroll]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !isDialogOpen) return;
    checkScroll();
    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [isDialogOpen, checkScroll]);

  const toggleSection = (key: CategoryKey) =>
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  const handleSave = () =>
    updateConsent({
      essential: true,
      marketing: targeting,
      functional,
      analytics: performance,
    });

  const handleAcceptAll = () => {
    setTargeting(true);
    setFunctional(true);
    setPerformance(true);
    acceptAll();
  };

  const handleRejectAll = () => {
    setTargeting(false);
    setFunctional(false);
    setPerformance(false);
    rejectAll();
  };

  const toggles: Record<
    Exclude<CategoryKey, "essential">,
    { checked: boolean; onChange: (v: boolean) => void }
  > = {
    targeting: { checked: targeting, onChange: setTargeting },
    functional: { checked: functional, onChange: setFunctional },
    performance: { checked: performance, onChange: setPerformance },
  };

  return (
    <DialogPrimitive.Root
      open={isDialogOpen}
      onOpenChange={(open) => {
        if (!open) closeDialog();
      }}
    >
      <AnimatePresence>
        {isDialogOpen && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild>
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.25, 1, 0.5, 1] }}
                className="fixed inset-0 z-[110] bg-black/60"
              />
            </DialogPrimitive.Overlay>

            <DialogPrimitive.Content asChild>
              <div className="pointer-events-none fixed inset-0 z-[111] flex items-center justify-center p-4 sm:p-6">
                <m.div
                  initial={{ opacity: 0, scale: 0.95, y: 15 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.25, ease: [0.25, 1, 0.5, 1] }}
                  className={cn(
                    "pointer-events-auto relative flex w-full max-w-[560px] flex-col",
                    "max-h-[86vh] overflow-hidden sm:max-h-[82vh]",
                    "rounded-lg border border-border bg-card/95 text-foreground",
                    "shadow-[0_20px_60px_-15px_rgba(0,0,0,0.12)] dark:shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)]",
                    "focus:outline-none",
                  )}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-px bg-gradient-to-r from-transparent via-zinc-400/20 to-transparent" />

                  {/* Pinned header */}
                  <div
                    className={cn(
                      "z-10 shrink-0 px-6 pb-4 pt-6 transition-colors sm:px-7 sm:pt-7",
                      canScrollUp && "border-b border-border/80 bg-card/60",
                    )}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <DialogPrimitive.Title className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                        Cookie Preferences
                      </DialogPrimitive.Title>
                      <DialogPrimitive.Close
                        className={cn(
                          "rounded-full p-1.5 text-zinc-500 dark:text-zinc-400",
                          "hover:bg-zinc-100 hover:text-foreground dark:hover:bg-zinc-800/80",
                          "transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        )}
                        aria-label="Close"
                      >
                        <X className="h-4 w-4" />
                      </DialogPrimitive.Close>
                    </div>
                  </div>

                  {/* Scrollable body */}
                  <div
                    ref={scrollRef}
                    className={cn(
                      "min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth",
                      "px-6 pb-5 pt-1 sm:px-7 sm:pb-6",
                      "[scrollbar-width:thin] [scrollbar-color:rgba(150,150,160,0.45)_transparent]",
                      "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent",
                      "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-300 dark:[&::-webkit-scrollbar-thumb]:bg-zinc-700/80",
                    )}
                  >
                    <DialogPrimitive.Description className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                      We use cookies and similar technologies to provide our
                      services, measure performance, and support advertising.
                      Essential cookies are required for the site to work and
                      cannot be turned off. You can allow or reject optional
                      cookies below. Learn more in our{" "}
                      <Link
                        href="/cookies"
                        prefetch={false}
                        onClick={closeDialog}
                        className={legalLinkClass}
                      >
                        Cookie Policy
                      </Link>
                      ,{" "}
                      <Link
                        href="/privacy"
                        prefetch={false}
                        onClick={closeDialog}
                        className={legalLinkClass}
                      >
                        Privacy Policy
                      </Link>
                      , and{" "}
                      <Link
                        href="/terms"
                        prefetch={false}
                        onClick={closeDialog}
                        className={legalLinkClass}
                      >
                        Terms of Service
                      </Link>
                      .
                    </DialogPrimitive.Description>

                    <div className="mt-5 divide-y divide-zinc-200/80 border-t border-zinc-200/80 dark:divide-zinc-800/80 dark:border-zinc-800/80">
                      {CATEGORIES.map(({ key, title, description }) => {
                        const isOpen = Boolean(expanded[key]);
                        const toggle =
                          key === "essential" ? null : toggles[key];
                        return (
                          <div key={key} className="py-3.5">
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => toggleSection(key)}
                                aria-expanded={isOpen}
                                className="group flex flex-1 select-none items-center gap-2.5 rounded-md py-1 text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                              >
                                <ChevronRight
                                  className={cn(
                                    "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 dark:text-zinc-500",
                                    isOpen && "rotate-90 text-foreground",
                                  )}
                                />
                                <span className="text-sm font-medium text-zinc-900 group-hover:text-foreground dark:text-zinc-100 sm:text-base">
                                  {title}
                                </span>
                              </button>

                              {toggle ? (
                                <Switch
                                  checked={toggle.checked}
                                  onCheckedChange={toggle.onChange}
                                  aria-label={`Toggle ${title}`}
                                />
                              ) : (
                                <span className="shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-400 sm:text-sm">
                                  Always Active
                                </span>
                              )}
                            </div>

                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <m.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{
                                    duration: 0.2,
                                    ease: "easeOut",
                                  }}
                                  className="overflow-hidden"
                                >
                                  <p className="pl-6 pr-2 pt-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-sm">
                                    {description}
                                  </p>
                                </m.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {canScrollDown && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-[68px] z-10 h-6 bg-gradient-to-t from-card/90 to-transparent sm:bottom-[64px]" />
                  )}

                  {/* Pinned footer */}
                  <div
                    className={cn(
                      "z-10 flex shrink-0 flex-col-reverse justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5",
                      "border-t border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800/80 dark:bg-zinc-900/40",
                      canScrollDown &&
                        "shadow-[0_-4px_12px_rgba(0,0,0,0.04)] dark:shadow-[0_-4px_12px_rgba(0,0,0,0.25)]",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleRejectAll}
                        className={outlineButtonClass}
                      >
                        Reject All
                      </button>
                      <button
                        type="button"
                        onClick={handleAcceptAll}
                        className={outlineButtonClass}
                      >
                        Accept all
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleSave}
                      className={cn(
                        "rounded-full px-5 py-2 text-xs font-semibold transition-all duration-200 sm:text-sm",
                        "bg-foreground text-background hover:bg-foreground/90",
                        "shadow-sm dark:shadow-[0_2px_12px_rgba(255,255,255,0.12)]",
                        "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      )}
                    >
                      Save preferences
                    </button>
                  </div>
                </m.div>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
