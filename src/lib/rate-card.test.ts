import { mergeRateCard, rateCardToForm } from "@/lib/rate-card";

describe("rate card", () => {
  test("an old web FB_POST value is shown and saved as FB_REEL", () => {
    const stored = [{ deliverable: "FB_POST" as const, pricePaise: 500 }];
    const form = rateCardToForm(stored);
    expect(form).toEqual({ FB_REEL: 500 });
    expect(mergeRateCard(stored, form)).toEqual([
      { deliverable: "FB_REEL", pricePaise: 500 },
    ]);
  });

  test("FB_REEL wins when both codes exist", () => {
    expect(
      rateCardToForm([
        { deliverable: "FB_POST", pricePaise: 1 },
        { deliverable: "FB_REEL", pricePaise: 2 },
      ]),
    ).toEqual({ FB_REEL: 2 });
  });

  test("codes the form does not show survive, cleared fields are removed", () => {
    expect(
      mergeRateCard(
        [
          { deliverable: "IG_POST", pricePaise: 100 },
          { deliverable: "IG_REEL", pricePaise: 200 },
          { deliverable: "IG_STORY", pricePaise: 300 },
        ],
        { IG_REEL: 250, IG_STORY: null },
      ),
    ).toEqual([
      { deliverable: "IG_POST", pricePaise: 100 },
      { deliverable: "IG_REEL", pricePaise: 250 },
    ]);
  });

  test("saving an unchanged form keeps every price", () => {
    const stored = [
      { deliverable: "IG_REEL" as const, pricePaise: 100 },
      { deliverable: "FB_REEL" as const, pricePaise: 200 },
    ];
    expect(mergeRateCard(stored, rateCardToForm(stored))).toEqual(stored);
  });

  test("notes stay with their price", () => {
    expect(
      mergeRateCard(
        [{ deliverable: "FB_POST", pricePaise: 100, note: "1 reel" }],
        { FB_REEL: 150 },
      ),
    ).toEqual([{ deliverable: "FB_REEL", pricePaise: 150, note: "1 reel" }]);
  });

  test("USAGE_ADDON is preserved through rateCardToForm and mergeRateCard", () => {
    const stored = [
      { deliverable: "USAGE_ADDON" as const, pricePaise: 250000 },
    ];
    expect(rateCardToForm(stored)).toEqual({ USAGE_ADDON: 250000 });
    expect(mergeRateCard(stored, { USAGE_ADDON: 300000 })).toEqual([
      { deliverable: "USAGE_ADDON", pricePaise: 300000 },
    ]);
  });
});
