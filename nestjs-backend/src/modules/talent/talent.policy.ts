/**
 * Talent visibility rules (pure, unit tested). A profile is visible to a
 * company only if it is VISIBLE, nobody blocked anybody, and minors are shown
 * to verified companies only (docs/BACKEND_ARCHITECTURE.md §4.6).
 */
import type {
  MediaKind,
  ProfileVisibility,
  TalentMediaSlot,
} from "@prisma/client";

export interface TalentVisibilityInput {
  visibility: ProfileVisibility;
  isMinor: boolean;
  blocked: boolean;
}

export function canCompanyView(
  talent: TalentVisibilityInput,
  viewer: { companyVerified: boolean },
): boolean {
  if (talent.visibility !== "VISIBLE" || talent.blocked) return false;
  return !talent.isMinor || viewer.companyVerified;
}

export const SLOT_LIMITS: Record<TalentMediaSlot, number> = {
  CASTING_PHOTO: 3,
  SAMPLE_REEL: 2,
  SHOWREEL: 1,
  PORTFOLIO: 6,
};

export const SLOT_KINDS: Record<TalentMediaSlot, MediaKind[]> = {
  CASTING_PHOTO: ["CASTING_PHOTO"],
  SAMPLE_REEL: ["SAMPLE_REEL"],
  SHOWREEL: ["SHOWREEL"],
  PORTFOLIO: ["PROFILE_PHOTO", "CASTING_PHOTO"],
};

/** Visibility after a DOB/consent change. Admin/user hides are never overridden. */
export function nextVisibility(
  current: ProfileVisibility,
  isMinor: boolean,
  consentApproved: boolean,
): ProfileVisibility {
  if (current === "HIDDEN_BY_ADMIN" || current === "HIDDEN_BY_USER")
    return current;
  if (isMinor && !consentApproved) return "HIDDEN_PENDING_CONSENT";
  return "VISIBLE";
}

export function followerTier(followers: number): string {
  if (followers < 10_000) return "NANO";
  if (followers < 100_000) return "MICRO";
  if (followers < 500_000) return "MID";
  if (followers < 1_000_000) return "MACRO";
  return "MEGA";
}
