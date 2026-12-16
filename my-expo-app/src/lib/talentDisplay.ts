/** Display helpers for talent profiles seen by companies. Same as the web `lib/talent-display.ts`. */
import type { SocialPlatform } from '@/api/types';

/** Profile link built from a visible handle when the stored URL is empty. */
export function socialProfileUrl(
  platform: SocialPlatform,
  handle: string,
  profileUrl: string | null
): string {
  if (profileUrl) return profileUrl;
  const name = encodeURIComponent(handle.replace(/^@/, ''));
  if (platform === 'YOUTUBE') return `https://www.youtube.com/@${name}`;
  if (platform === 'FACEBOOK') return `https://www.facebook.com/${name}`;
  return `https://www.instagram.com/${name}`;
}

/** "< 3h" style reply time from a median in minutes. */
export function responseLabel(minutes: number | null | undefined): string | null {
  if (minutes === null || minutes === undefined) return null;
  if (minutes < 60) return '< 1h';
  for (const hours of [3, 6, 12, 24]) if (minutes < hours * 60) return `< ${hours}h`;
  const days = Math.ceil(minutes / 1440);
  return `${days} day${days === 1 ? '' : 's'}`;
}

/** Whole days since an ISO time; null when there is none. */
export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  return Math.max(0, Math.floor((now - Date.parse(iso)) / 86_400_000));
}

/** "50K–250K", "50K+" or "Up to 250K". */
export function followerRange(min: number | null | undefined, max: number | null | undefined) {
  const short = (n: number) =>
    n >= 1_000_000
      ? `${+(n / 1_000_000).toFixed(1)}M`
      : n >= 1000
        ? `${+(n / 1000).toFixed(1)}K`
        : String(n);
  if (min != null && max != null) return `${short(min)}–${short(max)}`;
  if (min != null) return `${short(min)}+`;
  if (max != null) return `Up to ${short(max)}`;
  return null;
}
