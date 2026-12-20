import { unlockPricingLine } from "@/lib/unlock-pricing";

describe("unlockPricingLine", () => {
  it("uses the defaults", () => {
    expect(unlockPricingLine(undefined)).toBe(
      "1 credit for applicants · 2–3 credits for direct outreach",
    );
  });
  it("collapses an equal outreach range", () => {
    expect(
      unlockPricingLine({
        unlockCost: 2,
        outreachCostLow: 4,
        outreachCostHigh: 4,
      }),
    ).toBe("2 credits for applicants · 4 credits for direct outreach");
  });
});
