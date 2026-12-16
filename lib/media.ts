/**
 * Image variants written by the API (docs/API.md, "Media variants"): WebP
 * renditions at these widths. Mirror of `VARIANT_WIDTHS` in the API's
 * media.policy.ts. Ask for the smallest one that covers the rendered size
 * (avatars and logos: w320, cards and previews: w720, detail views: w1280).
 */
export const VARIANT_WIDTHS = [320, 720, 1280] as const;
export type MediaVariant = `w${(typeof VARIANT_WIDTHS)[number]}`;

interface MediaLike {
  url: string | null;
  variants: Record<string, string>;
}

/** URL of one variant, falling back to the original while variants are not ready. */
export function mediaSrc(
  media: MediaLike | null | undefined,
  variant: MediaVariant,
): string | undefined {
  return media?.variants[variant] ?? media?.url ?? undefined;
}
