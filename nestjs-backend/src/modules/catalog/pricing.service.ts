/**
 * Typed pricing settings (pricing_settings key/value, cached 10 min). Every
 * value has a safe default so a fresh database works before seeding.
 */
import { Injectable } from "@nestjs/common";
import { envConfig } from "../../config/env.validation";
import { CacheService } from "../../core/cache/cache.service";
import { PrismaService } from "../../core/prisma/prisma.service";

export interface PricingSettings {
  /** Applicants and accepted invitations. */
  unlockCost: number;
  /** Direct outreach up to and including the follower threshold, and above it. */
  outreachCostLow: number;
  outreachCostHigh: number;
  outreachFollowerThreshold: number;
  refundWindowHours: number;
  signupFreeCredits: number;
  featuredPricePaisePerDay: number;
  gstRateBps: number;
  sellerStateCode: string;
  maxFeaturedDays: number;
}

export const PRICING_DEFAULTS: PricingSettings = {
  unlockCost: 1,
  outreachCostLow: 2,
  outreachCostHigh: 3,
  outreachFollowerThreshold: 100_000,
  refundWindowHours: 72,
  signupFreeCredits: 5,
  featuredPricePaisePerDay: 49_900,
  gstRateBps: 1800,
  sellerStateCode: envConfig.SELLER_STATE_CODE,
  maxFeaturedDays: 30,
};

/** DB key ↔ typed field. */
export const PRICING_KEYS: Record<string, keyof PricingSettings> = {
  unlock_cost: "unlockCost",
  outreach_cost_low: "outreachCostLow",
  outreach_cost_high: "outreachCostHigh",
  outreach_follower_threshold: "outreachFollowerThreshold",
  refund_window_hours: "refundWindowHours",
  signup_free_credits: "signupFreeCredits",
  featured_price_paise_per_day: "featuredPricePaisePerDay",
  gst_rate_bps: "gstRateBps",
  seller_state_code: "sellerStateCode",
  max_featured_days: "maxFeaturedDays",
};

export const PRICING_CACHE_KEY = "pricing:settings";

@Injectable()
export class PricingService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async settings(): Promise<PricingSettings> {
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: typed parse of key/value settings rows
    return this.cache.getOrSet(PRICING_CACHE_KEY, 600, async () => {
      const rows = await this.db.pricingSetting.findMany();
      const settings: PricingSettings = { ...PRICING_DEFAULTS };
      for (const row of rows) {
        const field = PRICING_KEYS[row.key];
        if (!field) continue;
        const value = row.value;
        if (field === "sellerStateCode") {
          if (typeof value === "string" && /^\d{2}$/.test(value))
            settings.sellerStateCode = value;
        } else if (
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0
        ) {
          settings[field] = Math.round(value);
        }
      }
      return settings;
    });
  }

  async invalidate(): Promise<void> {
    await this.cache.del(PRICING_CACHE_KEY);
    await this.cache.delByTag("pricing");
  }
}
