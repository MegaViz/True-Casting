/**
 * Pieces shared by the two root layouts (app/(landing) and app/(app)): fonts,
 * SEO metadata, viewport and the brand color override.
 */
import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Noto_Sans_Devanagari,
  Noto_Sans_Telugu,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { project } from "@/config/project";
import { defaultSocialImage } from "@/lib/shared/seo/metadata-generator";
import { getRequiredSiteUrl } from "@/lib/site-config";

// Spotlight type system. Each family is exposed as a CSS variable consumed by
// the Tailwind theme tokens (--font-sans / --font-display).
// Bricolage Grotesque: expressive display sans (optical size + width axes) for headlines.
// Plus Jakarta Sans: UI and body. Noto Sans Telugu / Devanagari: fallbacks for
// తెలుగు and हिन्दी text so mixed-script copy keeps consistent weight.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-display",
  display: "swap",
  preload: true,
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-sans",
  display: "swap",
  preload: true,
  fallback: [
    "system-ui",
    "-apple-system",
    "BlinkMacSystemFont",
    "Segoe UI",
    "Roboto",
    "sans-serif",
  ],
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  variable: "--font-telugu",
  display: "swap",
  preload: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  display: "swap",
  preload: false,
});

const siteUrl = getRequiredSiteUrl();

// Brand accent colors from config/project.ts override the CSS tokens in
// app/globals.css. Emitted after the stylesheet so equal-specificity rules win.
export const brandColorCss = `:root{--accent:${project.colors.accent};--accent-hover:${project.colors.accentHover};--spotlight:${project.colors.spotlight}}.dark{--accent:${project.colors.accentDark};--accent-hover:${project.colors.accentHoverDark};--spotlight:${project.colors.spotlightDark}}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${project.name} | ${project.tagline}`,
    template: `%s | ${project.name}`,
  },
  description: project.description,
  applicationName: project.name,
  category: "Entertainment",
  authors: [{ name: project.legalName, url: siteUrl }],
  creator: project.legalName,
  publisher: project.legalName,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    title: `${project.name} | ${project.tagline}`,
    description: project.description,
    siteName: project.name,
    images: [defaultSocialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: `${project.name} | ${project.tagline}`,
    description: project.description,
    images: [project.logos.socialPreview],
    ...(project.social.twitterHandle
      ? { site: `@${project.social.twitterHandle}` }
      : {}),
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION || "",
    yandex: process.env.NEXT_PUBLIC_YANDEX_VERIFICATION || "",
  },
  icons: {
    icon: [
      { url: project.logos.favicon, type: "image/x-icon" },
      { url: project.logos.icon192, sizes: "192x192", type: "image/png" },
      { url: project.logos.icon512, sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: project.logos.icon192 }],
  },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f19" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const fontClassNames = `${bricolage.variable} ${jakarta.variable} ${notoTelugu.variable} ${notoDevanagari.variable}`;
