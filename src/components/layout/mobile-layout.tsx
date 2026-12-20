"use client";

import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import * as React from "react";
import { ContentHeader } from "@/components/layout/content-header";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { useShellConfig } from "@/components/layout/shell-config";
import { BrandLogo } from "@/components/shared/brand-logo";
import { RouteTransition } from "@/components/shared/page-transition";
import { Button } from "@/components/ui/button";
/**
 * Mobile app shell: content area plus a slide-in navigation drawer.
 * The drawer implements a manual focus trap and Escape/backdrop dismissal.
 */
import { X } from "@/components/ui/icons";
import { getPageBottomPadding } from "@/lib/shared/config";
import { useResponsiveLayout } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

interface MobileLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export function MobileLayout({ children, className }: MobileLayoutProps) {
  const pathname = usePathname();
  const { isDrawerOpen, openDrawer, closeDrawer } = useResponsiveLayout();
  const drawerRef = React.useRef<HTMLDivElement>(null);
  const backdropRef = React.useRef<HTMLDivElement>(null);

  const reduceMotion = useReducedMotion();
  const mainRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    if (pathname && mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // Full-bleed routes manage their own scrolling, so main must not clip them.
  const { banner, surfaceLabel, brandTitle, brandSubtitle } = useShellConfig();
  const isFullBleed = /\/chat\/[^/]+$/.test(pathname ?? "");
  const { mobile: bottomPadding } = getPageBottomPadding(pathname);

  // Focus trap: while the drawer is open, Tab cycles between its first and
  // last focusable elements so keyboard users cannot reach the page behind it.
  React.useEffect(() => {
    if (isDrawerOpen) {
      const drawer = drawerRef.current;
      if (!drawer) return;

      const focusableElements = drawer.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      const firstElement = focusableElements[0] as HTMLElement;
      const lastElement = focusableElements[
        focusableElements.length - 1
      ] as HTMLElement;

      if (firstElement) firstElement.focus();

      const handleTabKey = (e: KeyboardEvent) => {
        if (e.key !== "Tab") return;
        const isShift = e.shiftKey;
        const active = document.activeElement;

        if (isShift && active === firstElement) {
          e.preventDefault();
          lastElement?.focus();
        } else if (!isShift && active === lastElement) {
          e.preventDefault();
          firstElement?.focus();
        }
      };

      const handleEscapeKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") closeDrawer();
      };

      document.addEventListener("keydown", handleTabKey);
      document.addEventListener("keydown", handleEscapeKey);

      return () => {
        document.removeEventListener("keydown", handleTabKey);
        document.removeEventListener("keydown", handleEscapeKey);
      };
    }
  }, [isDrawerOpen, closeDrawer]);

  // Only close on direct backdrop clicks; clicks bubbling up from the drawer
  // also pass through this handler but must not dismiss it.
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === backdropRef.current) closeDrawer();
  };

  return (
    <div className="flex flex-col h-screen h-dvh overflow-hidden bg-background text-foreground relative">
      {/* Main content */}
      <div className="flex-1 overflow-hidden relative">
        <main
          ref={mainRef}
          className={cn(
            "flex h-full flex-col",
            isFullBleed ? "overflow-hidden" : "overflow-y-auto",
            className,
          )}
          aria-label="Main content"
        >
          <ContentHeader
            onMobileMenuClick={openDrawer}
            className="sticky top-0 z-40 h-11 flex-shrink-0"
          />
          {banner}

          {isFullBleed ? (
            <RouteTransition className="min-h-0 flex-1">
              {children}
            </RouteTransition>
          ) : (
            <RouteTransition
              className={cn(
                "mx-auto w-full px-3 pt-3 space-y-3",
                bottomPadding,
                "pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))]",
              )}
            >
              {children}
            </RouteTransition>
          )}
        </main>
      </div>

      {/* Drawer */}
      <AnimatePresence>
        {isDrawerOpen && (
          <React.Fragment key="mobile-drawer">
            <m.div
              ref={backdropRef}
              className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]"
              onClick={handleBackdropClick}
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                duration: reduceMotion ? 0 : 0.22,
                ease: "easeOut",
              }}
            />
            <m.div
              ref={drawerRef}
              data-app-sidebar
              className={cn(
                "fixed left-0 top-0 bottom-0 z-50 w-[82vw] max-w-[320px]",
                "bg-sidebar border-r border-sidebar-border flex flex-col",
                "rounded-r-xl shadow-lg overflow-hidden pt-[env(safe-area-inset-top,0px)]",
              )}
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{
                x: "-100%",
                transition: reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: [0.32, 0.72, 0, 1] },
              }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 420, damping: 40, mass: 0.9 }
              }
              // Swipe left to dismiss; vertical scrolling inside stays native.
              drag="x"
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0.7, right: 0 }}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                if (info.offset.x < -80 || info.velocity.x < -500) {
                  closeDrawer();
                }
              }}
            >
              <div className="flex h-13 w-full flex-shrink-0 items-center gap-2 border-b border-sidebar-border px-3.5">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {brandTitle ? (
                    <>
                      <BrandLogo mark height={24} tone="dark" />
                      <span className="truncate font-display text-[16px] font-bold tracking-[-0.025em] text-[#F7F3EF]">
                        {brandTitle}
                      </span>
                      {brandSubtitle && (
                        <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {brandSubtitle}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <BrandLogo height={24} tone="dark" />
                      {surfaceLabel && (
                        <span className="truncate rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {surfaceLabel}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={closeDrawer}
                  className="h-11 w-11 flex-shrink-0 sm:h-9 sm:w-9"
                  aria-label="Close navigation menu"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <m.div
                className="flex flex-1 min-h-0 flex-col overflow-hidden"
                initial={reduceMotion ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: 0.06,
                  duration: 0.28,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <MobileSidebar
                  className="min-h-0 flex-1"
                  onNavigate={closeDrawer}
                />
              </m.div>
            </m.div>
          </React.Fragment>
        )}
      </AnimatePresence>
    </div>
  );
}
