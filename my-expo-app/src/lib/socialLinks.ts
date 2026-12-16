/**
 * Social post validation matching `lib/social-links.ts` and
 * `nestjs-backend/src/core/text/social-links.ts`.
 */
const SOCIAL_POST_HOSTS = new Set([
  'instagram.com',
  'www.instagram.com',
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'fb.watch',
]);

/** True for an https link on Instagram, YouTube or Facebook. */
export function isSocialPostUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && SOCIAL_POST_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}
