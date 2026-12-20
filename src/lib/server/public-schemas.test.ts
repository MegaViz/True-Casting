import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  checkShape,
  publicListingSchema,
  publicProfileSchema,
} from "@/lib/server/public-schemas";

const talentProfile = {
  status: "live",
  type: "talent",
  handle: "asha",
  talent: {
    id: "t1",
    handle: "asha",
    displayName: "Asha R",
    stageName: null,
    profilePhoto: null,
    cityId: 12,
    bio: "Actor",
    languageCodes: ["te"],
    categoryCodes: ["ACTOR"],
    nicheCodes: [],
    followerTier: "MICRO",
    primaryPlatform: "INSTAGRAM",
    media: { castingPhotos: [], showreel: [], portfolio: [] },
    kycVerified: true,
  },
};

const listing = {
  id: "l1",
  slug: "lead-role",
  type: "CASTING",
  title: "Lead role",
  description: "Short film",
  categoryCodes: [],
  languageCodes: ["te"],
  cityIds: [12],
  isRemote: false,
  compensationType: "PAID",
  applyBy: null,
  roles: [{ title: "Lead", gender: null, ageMin: 20, ageMax: 30 }],
  company: { handle: "acme", name: "Acme", verified: true, logoUrl: null },
  publishedAt: "2026-12-01T00:00:00.000Z",
};

describe("public response schemas", () => {
  afterEach(() => jest.restoreAllMocks());

  it("accepts live and moved profiles", () => {
    expect(publicProfileSchema.safeParse(talentProfile).success).toBe(true);
    expect(
      publicProfileSchema.safeParse({
        status: "moved",
        type: "company",
        handle: "acme",
      }).success,
    ).toBe(true);
  });

  it("accepts enum values the web does not know yet", () => {
    expect(
      publicListingSchema.safeParse({ ...listing, compensationType: "NEW" })
        .success,
    ).toBe(true);
  });

  it("drops fields outside the contract", () => {
    const parsed = publicListingSchema.parse({ ...listing, internal: 1 });
    expect(parsed).not.toHaveProperty("internal");
  });

  it("turns a drifted response into null and logs it", () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    const { displayName: _dropped, ...talent } = talentProfile.talent;
    const drifted = { ...talentProfile, talent };

    expect(
      checkShape("/public/profiles/asha", drifted, publicProfileSchema),
    ).toBeNull();
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("passes data through when no schema is given", () => {
    const data = { anything: true };
    expect(checkShape("/x", data)).toBe(data);
  });
});
