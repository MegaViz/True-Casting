/**
 * Root layout of the marketing site. No request-time APIs, so pages can be statically rendered and served from the CDN.
 */
import "@/app/globals.css";
import "@/styles/landing.css";
import { LandingShell } from "@/app/(landing)/components/shell/landing-shell";
import {
  fontClassNames,
  metadata as rootMetadata,
  viewport as rootViewport,
} from "@/lib/root-layout";
import { RootProviders } from "@/providers/root-providers";

export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-surface="public"
      data-scroll-behavior="smooth"
      className={fontClassNames}
    >
      <body className="font-sans antialiased">
        <RootProviders>
          <LandingShell>{children}</LandingShell>
        </RootProviders>
      </body>
    </html>
  );
}
