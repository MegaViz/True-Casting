/**
 * Typed feature flags: env defaults, overridden at runtime by
 * `app_config.feature_flags` (cached 60 s, invalidated on admin change).
 */
import {
  Inject,
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import type { Redis } from "ioredis";
import { envConfig } from "../../config/env.validation";
import { PAYMENT_PROVIDER, type PaymentProvider } from "../adapters/adapters";
import { CacheService } from "../cache/cache.service";
import { PrismaService } from "../prisma/prisma.service";
import { CHANNELS, RedisService } from "../redis/redis.service";

export interface FeatureFlags {
  phoneLogin: boolean;
  googleLogin: boolean;
  purchases: boolean;
  featuredListings: boolean;
  emailNotifications: boolean;
  maintenance: boolean;
  /** Member enrolment in two-factor authentication. Enrolled accounts are challenged whatever this says (D7). */
  memberMfa: boolean;
  chatReceipts: boolean;
  chatPresence: boolean;
  /** New threads become end-to-end encrypted once contacts are revealed and every participant has a device. */
  e2eeChat: boolean;
}

export const FEATURE_FLAG_NAMES: readonly (keyof FeatureFlags)[] = [
  "phoneLogin",
  "googleLogin",
  "purchases",
  "featuredListings",
  "emailNotifications",
  "maintenance",
  "memberMfa",
  "chatReceipts",
  "chatPresence",
  "e2eeChat",
];

export const APP_CONFIG_CACHE_KEY = "appcfg";

/** In-process memo of the resolved flags; cleared at once by `appConfigChanged` pub/sub. */
const MEMO_MS = process.env.NODE_ENV === "test" ? 0 : 5_000;

@Injectable()
export class FeatureFlagsService implements OnModuleInit, OnModuleDestroy {
  private memo?: { flags: FeatureFlags; until: number };
  private subscriber?: Redis;

  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly redis: RedisService,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
  ) {}

  async onModuleInit(): Promise<void> {
    if (MEMO_MS === 0) return;
    this.subscriber = this.redis.subscriber();
    this.subscriber.on("message", () => {
      this.memo = undefined;
    });
    await this.subscriber
      .subscribe(CHANNELS.appConfigChanged)
      .catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined);
  }

  defaults(): FeatureFlags {
    return {
      phoneLogin: envConfig.FEATURE_PHONE_LOGIN,
      googleLogin: envConfig.FEATURE_GOOGLE_LOGIN,
      purchases: this.payments.enabled,
      featuredListings: envConfig.FEATURE_FEATURED_LISTINGS,
      emailNotifications: envConfig.FEATURE_EMAIL_NOTIFICATIONS,
      maintenance: envConfig.MAINTENANCE_MODE,
      memberMfa: envConfig.FEATURE_MEMBER_MFA,
      chatReceipts: envConfig.FEATURE_CHAT_RECEIPTS,
      chatPresence: envConfig.FEATURE_CHAT_PRESENCE,
      e2eeChat: envConfig.FEATURE_E2EE_CHAT,
    };
  }

  async all(): Promise<FeatureFlags> {
    if (this.memo && this.memo.until > Date.now()) return this.memo.flags;
    const flags = await this.resolve();
    if (MEMO_MS > 0) this.memo = { flags, until: Date.now() + MEMO_MS };
    return flags;
  }

  private async resolve(): Promise<FeatureFlags> {
    const overrides = await this.cache.getOrSet(
      `${APP_CONFIG_CACHE_KEY}:flags`,
      60,
      async () => {
        const row = await this.db.appConfig.findUnique({
          where: { key: "feature_flags" },
        });
        return (row?.value ?? {}) as Partial<
          Record<keyof FeatureFlags, unknown>
        >;
      },
    );
    const flags = this.defaults();
    for (const name of FEATURE_FLAG_NAMES) {
      if (typeof overrides[name] === "boolean")
        flags[name] = overrides[name] as boolean;
    }
    // Purchases can never be switched on without a live payment adapter.
    if (!this.payments.enabled) flags.purchases = false;
    if (envConfig.GOOGLE_CLIENT_IDS.length === 0) flags.googleLogin = false;
    return flags;
  }

  async isEnabled(name: keyof FeatureFlags): Promise<boolean> {
    return (await this.all())[name];
  }

  async invalidate(): Promise<void> {
    this.memo = undefined;
    await this.cache.del(`${APP_CONFIG_CACHE_KEY}:flags`, APP_CONFIG_CACHE_KEY);
    await this.redis
      .publish(CHANNELS.appConfigChanged, { at: Date.now() })
      .catch(() => undefined);
  }
}
