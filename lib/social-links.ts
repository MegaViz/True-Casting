/**
 * Social post validation + extended social platform detection/URL helpers.
 * Keep SOCIAL_POST_HOSTS in sync with nestjs-backend/src/core/text/social-links.ts.
 */
import type { SocialPlatform } from "@/lib/api/types";

const SOCIAL_POST_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "fb.watch",
]);

/** True for an https link on Instagram, YouTube or Facebook. */
export function isSocialPostUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      SOCIAL_POST_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export type ExtendedSocialPlatform =
  | SocialPlatform
  | "X"
  | "LINKEDIN"
  | "TIKTOK"
  | "THREADS"
  | "SNAPCHAT"
  | "PINTEREST"
  | "TWITCH"
  | "SPOTIFY"
  | "GITHUB"
  | "BEHANCE"
  | "DRIBBBLE"
  | "VIMEO"
  | "OTHER";

export interface ExtraSocialOption {
  value: Exclude<ExtendedSocialPlatform, SocialPlatform>;
  label: string;
  placeholder: string;
  baseUrl?: string;
}

export const EXTRA_SOCIAL_OPTIONS: readonly ExtraSocialOption[] = [
  {
    value: "X",
    label: "X (Twitter)",
    placeholder: "@handle or https://x.com/...",
    baseUrl: "https://x.com/",
  },
  {
    value: "LINKEDIN",
    label: "LinkedIn",
    placeholder: "username or https://linkedin.com/in/...",
    baseUrl: "https://www.linkedin.com/in/",
  },
  {
    value: "TIKTOK",
    label: "TikTok",
    placeholder: "@handle or https://tiktok.com/@...",
    baseUrl: "https://www.tiktok.com/@",
  },
  {
    value: "THREADS",
    label: "Threads",
    placeholder: "@handle or https://threads.net/@...",
    baseUrl: "https://www.threads.net/@",
  },
  {
    value: "SNAPCHAT",
    label: "Snapchat",
    placeholder: "username or https://snapchat.com/add/...",
    baseUrl: "https://www.snapchat.com/add/",
  },
  {
    value: "PINTEREST",
    label: "Pinterest",
    placeholder: "username or https://pinterest.com/...",
    baseUrl: "https://www.pinterest.com/",
  },
  {
    value: "TWITCH",
    label: "Twitch",
    placeholder: "channel or https://twitch.tv/...",
    baseUrl: "https://www.twitch.tv/",
  },
  {
    value: "SPOTIFY",
    label: "Spotify",
    placeholder: "https://open.spotify.com/...",
  },
  {
    value: "GITHUB",
    label: "GitHub",
    placeholder: "username or https://github.com/...",
    baseUrl: "https://github.com/",
  },
  {
    value: "BEHANCE",
    label: "Behance",
    placeholder: "username or https://behance.net/...",
    baseUrl: "https://www.behance.net/",
  },
  {
    value: "DRIBBBLE",
    label: "Dribbble",
    placeholder: "username or https://dribbble.com/...",
    baseUrl: "https://dribbble.com/",
  },
  {
    value: "VIMEO",
    label: "Vimeo",
    placeholder: "username or https://vimeo.com/...",
    baseUrl: "https://vimeo.com/",
  },
  {
    value: "OTHER",
    label: "Other social",
    placeholder: "https://...",
  },
];

const HOST_MAP: [string[], ExtendedSocialPlatform][] = [
  [["instagram.com"], "INSTAGRAM"],
  [["youtube.com", "youtu.be"], "YOUTUBE"],
  [["facebook.com", "fb.com", "fb.watch"], "FACEBOOK"],
  [["x.com", "twitter.com"], "X"],
  [["linkedin.com"], "LINKEDIN"],
  [["tiktok.com"], "TIKTOK"],
  [["threads.net", "threads.com"], "THREADS"],
  [["snapchat.com"], "SNAPCHAT"],
  [["pinterest.com", "pin.it"], "PINTEREST"],
  [["twitch.tv"], "TWITCH"],
  [["spotify.com"], "SPOTIFY"],
  [["github.com"], "GITHUB"],
  [["behance.net"], "BEHANCE"],
  [["dribbble.com"], "DRIBBBLE"],
  [["vimeo.com"], "VIMEO"],
];

const LABEL_MAP: Record<string, ExtendedSocialPlatform> = {
  instagram: "INSTAGRAM",
  youtube: "YOUTUBE",
  facebook: "FACEBOOK",
  twitter: "X",
  "x (twitter)": "X",
  x: "X",
  linkedin: "LINKEDIN",
  tiktok: "TIKTOK",
  threads: "THREADS",
  snapchat: "SNAPCHAT",
  pinterest: "PINTEREST",
  twitch: "TWITCH",
  spotify: "SPOTIFY",
  github: "GITHUB",
  behance: "BEHANCE",
  dribbble: "DRIBBBLE",
  vimeo: "VIMEO",
};

/** Detects a known social platform from a URL hostname or label. */
export function detectSocialPlatform(
  url: string | null | undefined,
  label?: string | null,
): ExtendedSocialPlatform {
  if (url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      for (const [domains, platform] of HOST_MAP) {
        if (domains.some((d) => host === d || host.endsWith(`.${d}`))) {
          return platform;
        }
      }
    } catch {
      // fall through to label matching
    }
  }
  const normalized = label?.trim().toLowerCase();
  if (normalized && LABEL_MAP[normalized]) return LABEL_MAP[normalized];
  return "OTHER";
}

/** True when a TalentLink points to a recognized social platform. */
export function isSocialLink(
  url: string | null | undefined,
  label?: string | null,
): boolean {
  if (detectSocialPlatform(url, label) !== "OTHER") return true;
  return label?.trim().toLowerCase() === "other social";
}

/** Normalizes a pasted URL or @handle into a full https:// URL for the chosen platform. */
export function buildSocialUrl(
  platform: Exclude<ExtendedSocialPlatform, SocialPlatform>,
  rawInput: string,
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes(".") && !trimmed.startsWith("@")) {
    return `https://${trimmed}`;
  }
  const clean = trimmed.replace(/^@/, "");
  const option = EXTRA_SOCIAL_OPTIONS.find((o) => o.value === platform);
  if (option?.baseUrl) {
    return `${option.baseUrl}${encodeURIComponent(clean)}`;
  }
  return `https://${trimmed}`;
}

/** Extracts a readable @handle or path slug from a social profile URL. */
export function socialHandleFromUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length === 0) return parsed.hostname.replace(/^www\./, "");
    // Handle /in/username or /add/username patterns cleanly
    const candidate =
      (segments[0] === "in" ||
        segments[0] === "add" ||
        segments[0] === "user") &&
      segments[1]
        ? segments[1]
        : segments[0];
    return candidate.startsWith("@") ? candidate : `@${candidate}`;
  } catch {
    return url;
  }
}

export function socialPlatformLabel(platform: ExtendedSocialPlatform): string {
  if (platform === "INSTAGRAM") return "Instagram";
  if (platform === "YOUTUBE") return "YouTube";
  if (platform === "FACEBOOK") return "Facebook";
  return (
    EXTRA_SOCIAL_OPTIONS.find((o) => o.value === platform)?.label ?? "Social"
  );
}
