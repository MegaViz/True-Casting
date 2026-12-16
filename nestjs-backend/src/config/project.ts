// -----------------------------------------------------------------------------
// GENERATED FILE DO NOT EDIT DIRECTLY.
// Source: config/project.ts
// Run 'node scripts/sync-project-config.mjs' to sync.
// -----------------------------------------------------------------------------

/**
 * Project identity — the single source of truth for every brand string.
 *
 * Frontend imports this file directly (`@/config/project`). Each backend gets a
 * verbatim copy at `<backend>/src/config/project.ts`; run
 * `npm run sync:project` after editing (`npm run check:project` verifies it).
 *
 * Keep this file dependency-free: it is compiled by Next.js and by three
 * separate backend builds.
 */

export const project = {
  /** Display name used in UI copy, page titles and emails. */
  name: "True Casting",
  /** Short name for the PWA manifest and tight UI spots. */
  shortName: "True Casting",
  /** Legal entity shown in the footer copyright line. */
  legalName: "True Casting",
  tagline: "Get cast. Get collabs.",
  description:
    "True Casting is a free app where actors, creators and film crew in Hyderabad find casting calls and brand collaborations from verified companies, and where those companies find and hire them safely.",

  /** Bare domain without protocol. */
  domain: "truecasting.in",
  /** Public marketing / app origin (absolute URLs fall back to this). */
  url: "https://truecasting.in",

  supportEmail: "support@truecasting.in",
  /** Default sender for transactional email (overridden by EMAIL_FROM_ADDRESS). */
  emailFrom: "True Casting <no-reply@truecasting.in>",

  /**
   * Machine-safe slug: lowercase letters, digits, and dashes. Used for service
   * names, JWT issuer/audience defaults, and backup file names.
   */
  slug: "true-casting",
  /** Prefix for cookies set by the app (e.g. `<prefix>_trusted_device`). */
  cookiePrefix: "tc",
  /** Prefix for browser localStorage/sessionStorage keys. */
  storagePrefix: "tc",
  /** Prefix for Redis keys (`<prefix>:<env>:...`). */
  cachePrefix: "tc",
  /** Prefix for Prometheus metric names (`<prefix>_http_requests_total`). */
  metricsPrefix: "tc",

  /** Brand colors. `accent` drives buttons/links; dark variants apply in dark mode. */
  colors: {
    /** Premiere Red: primary brand color. */
    accent: "#D7263D",
    accentHover: "#B81B31",
    accentDark: "#FF5C70",
    accentHoverDark: "#FF8090",
    /** Spotlight Gold: secondary highlight (badges, underlines, glows). */
    spotlight: "#F2A93B",
    spotlightDark: "#F7BD57",
    /** Browser UI / PWA theme color. */
    theme: "#D7263D",
  },

  /** Brand assets under /public/brand. Use new URLs when replacing artwork. */
  logos: {
    light: "/brand/true-casting-mark-light.svg",
    dark: "/brand/true-casting-mark-dark.svg",
    wordmarkLight: "/brand/true-casting-wordmark-light.svg",
    wordmarkDark: "/brand/true-casting-wordmark-dark.svg",
    favicon: "/brand/true-casting-favicon.ico",
    icon192: "/brand/true-casting-icon-192.png",
    icon512: "/brand/true-casting-icon-512.png",
    socialPreview: "/images/landing/shared/01-home-social.png",
    /** Absolute URLs used in emails (must be publicly reachable). */
    emailWordmark:
      "https://truecasting.in/brand/true-casting-wordmark-light.png",
    emailWordmarkDark:
      "https://truecasting.in/brand/true-casting-wordmark-dark.png",
  },

  /** Social links; leave a value empty to hide that icon. */
  social: {
    twitterHandle: "",
    twitter: "",
    github: "",
    linkedin: "",
    instagram: "",
    youtube: "",
  },

  /** Mobile app store links; empty strings show "Coming soon" pre-launch. */
  apps: {
    appStore: "",
    playStore: "",
  },
} as const;

/** Namespaced browser-storage key, e.g. storageKey("user_data") → "tc_user_data". */
export function storageKey(name: string): string {
  return `${project.storagePrefix}_${name}`;
}

/** Namespaced cookie name, e.g. cookieName("trusted_device") → "tc_trusted_device". */
export function cookieName(name: string): string {
  return `${project.cookiePrefix}_${name}`;
}
