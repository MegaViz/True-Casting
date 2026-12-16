/**
 * Staff security policy (`app_config.security_policy`): whether Super Admins must
 * use two-factor authentication. Kept apart from the feature flags, which are
 * published to every client by /public/app-config (T2).
 */
import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import type { Redis } from "ioredis";
import {
  DEFAULT_SECURITY_POLICY,
  type SecurityPolicy,
} from "../../modules/auth/mfa/mfa.rules";
import { PrismaService } from "../prisma/prisma.service";
import { CHANNELS, RedisService } from "../redis/redis.service";

export const SECURITY_POLICY_KEY = "security_policy";
const MEMO_MS = process.env.NODE_ENV === "test" ? 0 : 5_000;

@Injectable()
export class SecurityPolicyService implements OnModuleInit, OnModuleDestroy {
  private memo?: { policy: SecurityPolicy; until: number };
  private subscriber?: Redis;

  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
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

  async get(): Promise<SecurityPolicy> {
    if (this.memo && this.memo.until > Date.now()) return this.memo.policy;
    const row = await this.db.appConfig.findUnique({
      where: { key: SECURITY_POLICY_KEY },
    });
    const value = (row?.value ?? {}) as Partial<SecurityPolicy>;
    const policy: SecurityPolicy = {
      ...DEFAULT_SECURITY_POLICY,
      superAdminMfaRequired: value.superAdminMfaRequired === true,
    };
    if (MEMO_MS > 0) this.memo = { policy, until: Date.now() + MEMO_MS };
    return policy;
  }

  async set(policy: SecurityPolicy, updatedBy: string): Promise<void> {
    await this.db.appConfig.upsert({
      where: { key: SECURITY_POLICY_KEY },
      create: { key: SECURITY_POLICY_KEY, value: { ...policy }, updatedBy },
      update: { value: { ...policy }, updatedBy },
    });
    this.memo = undefined;
    await this.redis
      .publish(CHANNELS.appConfigChanged, { at: Date.now() })
      .catch(() => undefined);
  }
}
