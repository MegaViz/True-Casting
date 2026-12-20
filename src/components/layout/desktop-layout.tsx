"use client";

/**
 * Desktop app shell: fixed sidebar + rounded content panel. Handles per-route
 * scroll reset, full-bleed routes (chat), and route-change content animation.
 */
import { usePathname } from "next/navigation";
import type * as React from "react";
import { useEffect, useRef } from "react";
import { ContentHeader } from "@/components/layout/content-header";
import { DesktopSidebar } from "@/components/layout/desktop-sidebar";
import { useShellConfig } from "@/components/layout/shell-config";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { RouteTransition } from "@/components/shared/page-transition";
import { getPageBottomPadding } from "@/lib/shared/config";
import { useResponsiveLayout } from "@/lib/shared/contexts/responsive-layout-context";
import { cn } from "@/lib/utils";

interface DesktopLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export function DesktopLayout({ children, className }: DesktopLayoutProps) {
  const pathname = usePathname();
  const { sidebarCollapsed } = useResponsiveLayout();
  const { banner } = useShellConfig();
  // Chat renders its own scroll container, so the main element must not wrap it.
  const isFullBleed = /\/chat(\/|$)/.test(pathname ?? "");
  const { desktop: bottomPadding } = getPageBottomPadding(pathname);

  const mainRef = useRef<HTMLElement>(null);

  // New route starts at the top; children are re-mounted by route, not keyed here.
  useEffect(() => {
    if (pathname && mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  return (
    <WorkspaceShell sidebar={<DesktopSidebar />} collapsed={sidebarCollapsed}>
      <main
        ref={mainRef}
        className={cn(
          "flex-1 overflow-y-auto",
          isFullBleed && "flex min-h-0 flex-col overflow-hidden",
          className,
        )}
        aria-label="Main content"
      >
        <ContentHeader />
        {banner}

        <RouteTransition
          className={cn(
            isFullBleed
              ? "min-h-0 w-full flex-1"
              : cn(
                  "w-full px-4 lg:px-6 pt-3.5 space-y-4 h-full",
                  bottomPadding,
                ),
          )}
        >
          {children}
        </RouteTransition>
      </main>
    </WorkspaceShell>
  );
}
