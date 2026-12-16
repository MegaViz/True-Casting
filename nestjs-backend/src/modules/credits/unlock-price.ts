/** Price of opening a conversation, in credits (pure). */
import type { PricingSettings } from "../catalog/pricing.service";

export function unlockPrice(
  input: {
    /** The talent applied to this post (any status but withdrawn). */
    hasApplication: boolean;
    hasAcceptedInvitation: boolean;
    followersTotal: number;
  },
  settings: Pick<
    PricingSettings,
    | "unlockCost"
    | "outreachCostLow"
    | "outreachCostHigh"
    | "outreachFollowerThreshold"
  >,
): { cost: number; kind: "APPLICANT" | "DIRECT" } {
  if (input.hasApplication || input.hasAcceptedInvitation)
    return { cost: settings.unlockCost, kind: "APPLICANT" };
  return {
    cost:
      input.followersTotal > settings.outreachFollowerThreshold
        ? settings.outreachCostHigh
        : settings.outreachCostLow,
    kind: "DIRECT",
  };
}
