/**
 * Unified marketing page shell (Server Component):
 * - Scans public/images/landing/ once per request
 * - Wraps LandingLayoutWrapper (#landing-scroll-container) + LandingMediaProvider
 * - Renders LandingNavbar, main content, and LandingFooter once per route
 */
import type { ReactNode } from "react";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingLayoutWrapper } from "@/components/landing/landing-layout-wrapper";
import { LandingNavbar } from "@/components/landing/landing-navbar";
import { LandingMediaProvider } from "@/components/landing/media-context";
import { MotionRoot } from "@/components/landing/motion";
import { scanLandingMedia } from "@/lib/landing/media-scanner";

export function LandingShell({ children }: { children: ReactNode }) {
  const mediaMap = scanLandingMedia();

  return (
    <LandingLayoutWrapper>
      <LandingMediaProvider mediaMap={mediaMap}>
        <div className="marketing-typography flex min-h-full w-full shrink-0 flex-col bg-background font-sans text-foreground antialiased selection:bg-brand/25">
          <LandingNavbar />
          <main className="flex flex-1 flex-col">
            <div className="flex flex-1 flex-col">{children}</div>
          </main>
          <LandingFooter />
          <MotionRoot />
        </div>
      </LandingMediaProvider>
    </LandingLayoutWrapper>
  );
}
