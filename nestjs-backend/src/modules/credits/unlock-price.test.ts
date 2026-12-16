import { unlockPrice } from "./unlock-price";

const settings = {
  unlockCost: 1,
  outreachCostLow: 2,
  outreachCostHigh: 3,
  outreachFollowerThreshold: 100_000,
};
const price = (
  followersTotal: number,
  hasApplication = false,
  hasAcceptedInvitation = false,
) =>
  unlockPrice(
    { followersTotal, hasApplication, hasAcceptedInvitation },
    settings,
  );

describe("unlockPrice", () => {
  test("applicants and accepted invitations pay the applicant price", () => {
    expect(price(5_000_000, true)).toEqual({ cost: 1, kind: "APPLICANT" });
    expect(price(5_000_000, false, true)).toEqual({
      cost: 1,
      kind: "APPLICANT",
    });
  });

  test("direct outreach changes just above the threshold", () => {
    expect(price(0)).toEqual({ cost: 2, kind: "DIRECT" });
    expect(price(100_000).cost).toBe(2);
    expect(price(100_001).cost).toBe(3);
  });
});
