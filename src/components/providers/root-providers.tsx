/**
 * Global provider stack shared by both root layouts: cookies, theme, tooltips,
 * query, auth, offline state, route progress, toasts and the cookie banner.
 */
import { Suspense } from "react";
import { ReauthProvider } from "@/components/auth/reauth-dialog";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { CookieConsentProvider } from "@/components/providers/cookie-consent-provider";
import { MotionProvider } from "@/components/providers/motion-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { WebVitalsLazy } from "@/components/providers/web-vitals-lazy";
import { ToastProvider } from "@/components/toast/toast-provider";
import { OfflineIndicator } from "@/components/ui/offline-indicator";
import { RouteProgress } from "@/components/ui/route-progress";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import { QueryProvider } from "@/lib/query-client";
import { brandColorCss } from "@/lib/root-layout";
import { OfflineProvider } from "@/lib/shared/providers/offline-provider";

export function RootProviders({
  children,
  nonce,
}: {
  children: React.ReactNode;
  nonce?: string;
}) {
  return (
    <>
      <style
        id="brand-colors"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static CSS built from config/project.ts, no user input
        dangerouslySetInnerHTML={{ __html: brandColorCss }}
      />
      <CookieConsentProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
        >
          <TooltipProvider delayDuration={150} skipDelayDuration={0}>
            <QueryProvider>
              <AuthProvider>
                <ReauthProvider>
                  <OfflineProvider options={{ enableConnectivityCheck: false }}>
                    <Suspense fallback={null}>
                      <RouteProgress />
                    </Suspense>
                    <WebVitalsLazy />
                    {/* Global widgets use the light `m` component; the animation and layout features load after first paint. */}
                    <MotionProvider>
                      <OfflineIndicator />
                      {children}
                      <ToastProvider />
                      <CookieConsentBanner />
                    </MotionProvider>
                  </OfflineProvider>
                </ReauthProvider>
              </AuthProvider>
            </QueryProvider>
          </TooltipProvider>
        </ThemeProvider>
      </CookieConsentProvider>
    </>
  );
}
