/**
 * Manual KYC and self-reported social stats: documents go to the private
 * bucket and an admin decides; talent enter their own handles and numbers.
 */
import type {
  KycVerifier,
  SocialStatsProvider,
} from "../../core/adapters/adapters";

export const createManualKycVerifier = (): KycVerifier => ({
  provider: "manual",
  submit: async () => ({ status: "MANUAL_REVIEW" }),
});

export const createManualSocialStats = (): SocialStatsProvider => ({
  provider: "manual",
  badge: "self_reported",
});
