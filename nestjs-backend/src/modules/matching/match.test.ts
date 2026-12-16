import { type MatchListing, type MatchTalent, matchPercent } from "./match";

const empty: MatchListing = {
  type: "COLLAB",
  categoryCodes: [],
  cityIds: [],
  isRemote: false,
  languageCodes: [],
  nicheCodes: [],
  followerMin: null,
  followerMax: null,
  roles: [],
};
const talent: MatchTalent = {
  isMinor: false,
  categoryCodes: ["ACTOR"],
  cityId: 1,
  languageCodes: ["te"],
  nicheCodes: ["FASHION"],
  followersTotal: 60_000,
  gender: "FEMALE",
  screenAgeMin: 20,
  screenAgeMax: 28,
};
const full: MatchListing = {
  ...empty,
  categoryCodes: ["ACTOR"],
  cityIds: [1],
  languageCodes: ["te"],
  nicheCodes: ["FASHION"],
  followerMin: 50_000,
  followerMax: 100_000,
};
const role = (
  gender: string | null,
  ageMin: number | null,
  ageMax: number | null,
) => ({ gender, ageMin, ageMax });

describe("matchPercent", () => {
  test("full match is 100", () => {
    expect(matchPercent(full, talent)).toBe(100);
    expect(
      matchPercent(
        { ...full, type: "CASTING", roles: [role("FEMALE", 18, 25)] },
        talent,
      ),
    ).toBe(100);
  });

  test("nothing to compare, and minors, give null", () => {
    expect(matchPercent(empty, talent)).toBeNull();
    expect(matchPercent(full, { ...talent, isMinor: true })).toBeNull();
  });

  test.each<[string, Partial<MatchListing>, number]>([
    ["category", { categoryCodes: ["DANCER"] }, 60],
    ["city", { cityIds: [2] }, 80],
    ["language", { languageCodes: ["hi"] }, 80],
    ["niche", { nicheCodes: ["FOOD"] }, 90],
    ["followers below", { followerMin: 70_000 }, 90],
    ["followers above", { followerMin: null, followerMax: 50_000 }, 90],
  ])("a missed %s costs its points", (_name, patch, expected) => {
    expect(matchPercent({ ...full, ...patch }, talent)).toBe(expected);
  });

  test("skipped criteria do not count", () => {
    expect(matchPercent({ ...empty, categoryCodes: ["ACTOR"] }, talent)).toBe(
      100,
    );
    expect(
      matchPercent(
        { ...empty, categoryCodes: ["DANCER"], languageCodes: ["te"] },
        talent,
      ),
    ).toBe(33);
  });

  test("remote meets the city criterion", () => {
    expect(
      matchPercent({ ...full, cityIds: [2], isRemote: true }, talent),
    ).toBe(100);
  });

  test("casting roles: gender and screen age", () => {
    const casting = { ...empty, type: "CASTING" as const };
    expect(
      matchPercent({ ...casting, roles: [role("MALE", null, null)] }, talent),
    ).toBe(0);
    expect(
      matchPercent(
        {
          ...casting,
          roles: [role("MALE", null, null), role(null, null, null)],
        },
        talent,
      ),
    ).toBe(100);
    expect(
      matchPercent({ ...casting, roles: [role(null, 30, 40)] }, talent),
    ).toBe(0);
    expect(
      matchPercent({ ...casting, roles: [role(null, 28, null)] }, talent),
    ).toBe(100);
    expect(
      matchPercent(
        { ...casting, roles: [role(null, 20, 30)] },
        { ...talent, screenAgeMin: null, screenAgeMax: null },
      ),
    ).toBe(0);
  });
});
