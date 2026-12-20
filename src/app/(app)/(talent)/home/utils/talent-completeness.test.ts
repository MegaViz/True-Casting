import { describe, expect, it } from "@jest/globals";
import { pendingCompletenessItems } from "@/app/(app)/(talent)/home/utils/talent-completeness";
import type { OwnTalentProfile } from "@/lib/api/types";

function baseProfile(
  overrides: Partial<OwnTalentProfile> = {},
): OwnTalentProfile {
  return {
    id: "t1",
    displayName: "Asha",
    stageName: null,
    gender: "FEMALE",
    dob: "2000-01-01",
    age: 26,
    isMinor: false,
    cityId: 1,
    languageCodes: ["te"],
    bio: "Actor and creator",
    profilePhoto: {
      id: "m1",
      kind: "PROFILE_PHOTO",
      status: "READY",
      url: "https://cdn.example/photo.jpg",
      variants: null,
      durationSeconds: null,
    },
    categoryCodes: ["INFLUENCER"],
    interestCodes: ["FASHION"],
    minRatePaise: 50000,
    dayRatePaise: null,
    followersTotal: 1000,
    kycStatus: "APPROVED",
    visibility: "VISIBLE",
    completeness: 100,
    version: 1,
    onboarding: { step: "DONE", completedSteps: ["DONE"], missing: [] },
    creator: {
      nicheCodes: ["FASHION"],
      rateCard: [],
      audienceNotes: null,
      sampleReelUrls: ["https://ig.example/1", "https://ig.example/2"],
      sampleReelTitles: [],
    },
    casting: null,
    social: [
      {
        platform: "INSTAGRAM",
        handle: "asha",
        profileUrl: null,
        followers: 1000,
        engagementRate: null,
        badge: "self_reported",
      },
    ],
    media: {
      castingPhotos: [],
      sampleReels: [],
      showreel: [],
      portfolio: [],
    },
    links: [],
    guardian: null,
    guardianConsent: false,
    ...overrides,
  };
}

describe("pendingCompletenessItems", () => {
  it("returns empty when profile is 100% complete", () => {
    expect(pendingCompletenessItems(baseProfile())).toEqual([]);
  });

  it("identifies missing bio (5%) and creator sample reels (25%) for a 70% profile", () => {
    const items = pendingCompletenessItems(
      baseProfile({
        bio: null,
        completeness: 70,
        creator: {
          nicheCodes: ["FASHION"],
          rateCard: [],
          audienceNotes: null,
          sampleReelUrls: [],
          sampleReelTitles: [],
        },
      }),
    );
    expect(items).toEqual([
      {
        key: "bio",
        label: "Write a short bio",
        points: 5,
        section: "basic",
      },
      {
        key: "creator",
        label: "Complete creator details",
        hint: "Add 2 sample reels",
        points: 25,
        section: "creator",
      },
    ]);
  });
});
