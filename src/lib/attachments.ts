/** What a company really receives with an application (same rules as mobile). */
import type { TalentProfile } from "@/lib/api/types";

type Attached = Pick<TalentProfile, "creator" | "media">;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

function list(parts: string[]): string {
  return parts.length > 1
    ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`
    : (parts[0] ?? "");
}

export function castingAttachment(profile: Attached): string {
  const photos = profile.media.castingPhotos.filter((p) => p.media).length;
  const parts = photos ? [count(photos, "photo")] : [];
  if (profile.media.showreel.some((r) => r.media)) parts.push("showreel");
  return list(parts) || "Casting details";
}

export function creatorAttachment(profile: Attached): string {
  const reels =
    (profile.creator?.sampleReelUrls.length ?? 0) +
    profile.media.sampleReels.filter((r) => r.media).length;
  const parts = ["Stats"];
  if (profile.creator?.rateCard.length) parts.push("rates");
  if (reels) parts.push(count(reels, "sample reel"));
  return list(parts);
}
