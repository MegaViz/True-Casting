/**
 * Computes the pending items keeping a talent profile below 100% completeness,
 * mirroring `completeness()` in `nestjs-backend/src/modules/talent/talent.onboarding.ts`.
 */
import type { OwnTalentProfile } from "@/lib/api/types";

export type ProfileEditSection =
  | "basic"
  | "roles"
  | "open-to"
  | "creator"
  | "casting"
  | "rates"
  | "kyc";

export interface CompletenessPendingItem {
  key: string;
  label: string;
  hint?: string;
  points: number;
  section: ProfileEditSection;
}

function creatorHints(profile: OwnTalentProfile): string[] {
  const hints: string[] = [];
  if (profile.social.length < 1) hints.push("Connect a social channel");
  if ((profile.creator?.nicheCodes.length ?? 0) < 1) hints.push("Pick a niche");
  const reels =
    (profile.creator?.sampleReelUrls.length ?? 0) +
    profile.media.sampleReels.filter((r) => r.media).length;
  if (reels < 2) {
    const remaining = 2 - reels;
    hints.push(
      remaining === 1 ? "Add 1 more sample reel" : "Add 2 sample reels",
    );
  }
  return hints;
}

function castingHints(profile: OwnTalentProfile): string[] {
  const hints: string[] = [];
  const c = profile.casting;
  if (
    !c?.heightCm ||
    !c?.bodyType ||
    c.screenAgeMin == null ||
    c.screenAgeMax == null
  ) {
    hints.push("Add physical & screen age details");
  }
  const photos = profile.media.castingPhotos.filter((m) => m.media).length;
  if (photos < 3) {
    hints.push(
      `Upload ${3 - photos} casting photo${3 - photos > 1 ? "s" : ""}`,
    );
  }
  const missingScene = profile.onboarding.missing.some(
    (m) => m.step === "CASTING" && m.fields.includes("sceneComfortCodes"),
  );
  if (missingScene) hints.push("Confirm scene comfort");
  return hints;
}

function isBasicMissing(profile: OwnTalentProfile): boolean {
  return (
    !profile.displayName.trim() ||
    !profile.gender ||
    !profile.dob ||
    !profile.cityId ||
    profile.languageCodes.length === 0 ||
    (profile.isMinor && !profile.guardian?.name)
  );
}

function trackItems(profile: OwnTalentProfile): CompletenessPendingItem[] {
  const items: CompletenessPendingItem[] = [];
  const hasCreator = profile.categoryCodes.includes("INFLUENCER");
  const hasCasting = profile.categoryCodes.some((c) => c !== "INFLUENCER");
  const trackCount = (hasCreator ? 1 : 0) + (hasCasting ? 1 : 0);

  if (hasCreator) {
    const hints = creatorHints(profile);
    if (hints.length > 0) {
      items.push({
        key: "creator",
        label: "Complete creator details",
        hint: hints.join(" · "),
        points: trackCount === 2 ? 13 : 25,
        section: "creator",
      });
    }
  }
  if (hasCasting) {
    const hints = castingHints(profile);
    if (hints.length > 0) {
      items.push({
        key: "casting",
        label: "Complete casting details",
        hint: hints.join(" · "),
        points: hasCreator ? 12 : 25,
        section: "casting",
      });
    }
  }
  return items;
}

export function pendingCompletenessItems(
  profile: OwnTalentProfile,
): CompletenessPendingItem[] {
  const items: CompletenessPendingItem[] = [];

  if (isBasicMissing(profile)) {
    items.push({
      key: "basic",
      label: "Complete basic details",
      points: 25,
      section: "basic",
    });
  }
  if (!profile.profilePhoto) {
    items.push({
      key: "photo",
      label: "Add a profile photo",
      points: 10,
      section: "basic",
    });
  }
  if (!profile.bio?.trim()) {
    items.push({
      key: "bio",
      label: "Write a short bio",
      points: 5,
      section: "basic",
    });
  }
  if (profile.categoryCodes.length === 0) {
    items.push({
      key: "roles",
      label: "Select your roles",
      points: 10,
      section: "roles",
    });
  }
  if (profile.interestCodes.length === 0) {
    items.push({
      key: "interests",
      label: "Pick what you're open to",
      points: 5,
      section: "open-to",
    });
  }

  items.push(...trackItems(profile));

  const hasRates =
    profile.minRatePaise !== null ||
    profile.dayRatePaise !== null ||
    (profile.creator?.rateCard.length ?? 0) > 0;
  if (!hasRates) {
    items.push({
      key: "rates",
      label: "Set your rates",
      points: 10,
      section: "rates",
    });
  }

  if (
    profile.kycStatus === "NOT_SUBMITTED" ||
    profile.kycStatus === "REJECTED"
  ) {
    items.push({
      key: "kyc",
      label: "Submit ID verification",
      points: 10,
      section: "kyc",
    });
  }

  return items;
}
