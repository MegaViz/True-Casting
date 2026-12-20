/** Display helpers for talent profiles seen by companies. */
import type { SocialPlatform } from "@/lib/api/types";

/** Profile link built from a visible handle when the stored URL is empty. */
export function socialProfileUrl(
  platform: SocialPlatform,
  handle: string,
  profileUrl: string | null,
): string {
  if (profileUrl) return profileUrl;
  const name = encodeURIComponent(handle.replace(/^@/, ""));
  if (platform === "YOUTUBE") return `https://www.youtube.com/@${name}`;
  if (platform === "FACEBOOK") return `https://www.facebook.com/${name}`;
  return `https://www.instagram.com/${name}`;
}

/** "< 3h" style reply time from a median in minutes. */
export function responseLabel(
  minutes: number | null | undefined,
): string | null {
  if (minutes === null || minutes === undefined) return null;
  if (minutes < 60) return "< 1h";
  for (const hours of [3, 6, 12, 24])
    if (minutes < hours * 60) return `< ${hours}h`;
  const days = Math.ceil(minutes / 1440);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** "Updated today", "Updated 6 days ago". */
export function updatedLabel(
  iso: string | null,
  now = Date.now(),
): string | null {
  if (!iso) return null;
  const days = Math.floor((now - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return "Updated today";
  return `Updated ${days} day${days === 1 ? "" : "s"} ago`;
}
