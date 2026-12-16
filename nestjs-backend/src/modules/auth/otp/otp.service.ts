/**
 * Phone OTP sign-in for talent and companies (A1).
 *
 * request: normalise (+91 mobiles only in v1), per-phone and per-device
 * limits, store HMAC(phone|code) with an attempt counter in Redis (5 min),
 * hand the code to the `sms` queue (encrypted). The response is identical for
 * new and existing numbers.
 * verify: constant-time compare, 5 attempts per code, then find-or-create the
 * member in a serializable transaction and issue a session through the
 * existing issueSession().
 */
import crypto from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { AccountType, Member } from "@prisma/client";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { envConfig } from "../../../config/env.validation";
import {
  CAPTCHA_VERIFIER,
  type CaptchaVerifier,
} from "../../../core/adapters/adapters";
import { FeatureFlagsService } from "../../../core/config/feature-flags.service";
import { encryptField } from "../../../core/crypto/field-encryption";
import {
  hmac,
  randomNumericCode,
  safeEqualHex,
} from "../../../core/crypto/hmac";
import { DomainError } from "../../../core/errors/domain-error";
import { metrics } from "../../../core/observability/metrics";
import { TelemetryService } from "../../../core/observability/telemetry.service";
import {
  PrismaService,
  runInTransaction,
} from "../../../core/prisma/prisma.service";
import { QueueService } from "../../../core/queue/queue.service";
import { RateLimiterService } from "../../../core/rate-limit/rate-limiter.service";
import { RedisService } from "../../../core/redis/redis.service";
import type { SessionContext } from "../../../shared/utils/auth-session.util";
import { ConsentsService } from "../../accounts/consents.service";
import {
  ProvisioningService,
  splitFullName,
} from "../../accounts/provisioning.service";
import { AuthService, type SignInResult } from "../auth.service";
import { AuthEventsService } from "../events/auth-events.service";

const CODE_TTL_SECONDS = 300;
const RESEND_AFTER_SECONDS = 30;
const MAX_ATTEMPTS = 5;

/** Increments attempts only while the stored code is unchanged; returns the count. */
const BUMP_ATTEMPTS_LUA = `
if redis.call('HGET', KEYS[1], 'h') ~= ARGV[1] then return -1 end
local attempts = redis.call('HINCRBY', KEYS[1], 'a', 1)
if attempts >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1]) end
return attempts
`;

export function normalisePhone(raw: string): string {
  const parsed = parsePhoneNumberFromString(raw, "IN");
  const type = parsed?.getType();
  if (
    !parsed ||
    parsed.country !== "IN" ||
    !parsed.isValid() ||
    (type !== "MOBILE" && type !== "FIXED_LINE_OR_MOBILE")
  ) {
    throw new DomainError("PHONE_INVALID");
  }
  return parsed.number;
}

export interface OtpVerifyInput {
  phone: string;
  code: string;
  accountType?: AccountType;
  intent?: "SIGNUP" | "SIGNIN";
  deviceId: string;
  name?: string;
  workEmail?: string;
  consents?: {
    termsVersion: string;
    privacyVersion: string;
    whatsappOptIn?: boolean;
  };
}

type RedisWithOtp = RedisService["cache"] & {
  otpBumpAttempts(key: string, hash: string, max: number): Promise<number>;
};

@Injectable()
export class OtpService {
  private readonly cache: RedisWithOtp;

  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly limiter: RateLimiterService,
    private readonly queues: QueueService,
    private readonly flags: FeatureFlagsService,
    private readonly provisioning: ProvisioningService,
    private readonly consents: ConsentsService,
    private readonly auth: AuthService,
    private readonly events: AuthEventsService,
    private readonly telemetry: TelemetryService,
    @Inject(CAPTCHA_VERIFIER) private readonly captcha: CaptchaVerifier,
  ) {
    redis.cache.defineCommand("otpBumpAttempts", {
      numberOfKeys: 1,
      lua: BUMP_ATTEMPTS_LUA,
    });
    this.cache = redis.cache as RedisWithOtp;
  }

  private key(phone: string) {
    return this.redis.key("otp", phone);
  }

  private async assertEnabled(): Promise<void> {
    if (!(await this.flags.isEnabled("phoneLogin")))
      throw new DomainError("PHONE_LOGIN_DISABLED");
  }

  private async consume(
    policy: "otpRequestPhone" | "otpRequestDevice" | "otpVerifyPhone",
    key: string,
  ) {
    const result = await this.limiter.consume(policy, key);
    if (!result.allowed) {
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: Math.ceil(result.retryAfterMs / 1000),
      });
    }
  }

  private isTestNumber(phone: string): boolean {
    return (
      Boolean(envConfig.OTP_TEST_CODE) &&
      envConfig.OTP_TEST_NUMBERS.includes(phone)
    );
  }

  async request(input: {
    phone: string;
    deviceId?: string;
    captchaToken?: string;
    ip?: string;
  }) {
    await this.assertEnabled();
    if (!(await this.captcha.verify(input.captchaToken, input.ip)))
      throw new DomainError("FORBIDDEN");
    const phone = normalisePhone(input.phone);
    const testNumber = this.isTestNumber(phone);
    // Seed numbers send no SMS, so there is nothing to abuse: skip the per-phone and per-device limits.
    if (!testNumber) {
      await this.consume("otpRequestPhone", phone);
      if (input.deviceId)
        await this.consume("otpRequestDevice", input.deviceId);
    }

    const code = testNumber
      ? (envConfig.OTP_TEST_CODE as string)
      : randomNumericCode();
    await this.cache.hset(this.key(phone), {
      h: hmac(`${phone}|${code}`, "otp"),
      a: "0",
    });
    await this.cache.expire(this.key(phone), CODE_TTL_SECONDS);
    if (!testNumber) {
      await this.queues.add(
        "sms.send",
        { phone, codeEnc: encryptField(code), template: "otp_login" },
        { jobId: `otp:${phone}:${Date.now()}` },
      );
    }
    metrics.otpRequested.inc();
    this.telemetry.count("otp_requested");
    return { resendAfter: RESEND_AFTER_SECONDS, expiresIn: CODE_TTL_SECONDS };
  }

  private fail(errorCode: "OTP_INVALID" | "OTP_TOO_MANY_ATTEMPTS"): never {
    metrics.otpFailed.inc();
    this.telemetry.count("otp_failed");
    throw new DomainError(errorCode);
  }

  /** Compares in constant time and counts wrong attempts; does not consume the code. */
  private async matchCode(phone: string, code: string): Promise<void> {
    const [stored, attemptsRaw] = await this.cache.hmget(
      this.key(phone),
      "h",
      "a",
    );
    if (!stored) this.fail("OTP_INVALID");
    if (Number(attemptsRaw ?? 0) >= MAX_ATTEMPTS) {
      await this.cache.del(this.key(phone));
      this.fail("OTP_TOO_MANY_ATTEMPTS");
    }
    if (!safeEqualHex(stored, hmac(`${phone}|${code}`, "otp"))) {
      const count = await this.cache.otpBumpAttempts(
        this.key(phone),
        stored,
        MAX_ATTEMPTS,
      );
      this.fail(
        count >= MAX_ATTEMPTS ? "OTP_TOO_MANY_ATTEMPTS" : "OTP_INVALID",
      );
    }
  }

  /** Only the request that deletes the key wins, so a code works exactly once. */
  private async consumeCode(phone: string): Promise<void> {
    if ((await this.cache.del(this.key(phone))) !== 1) this.fail("OTP_INVALID");
  }

  /** Checks and consumes a code (re-confirmation flows such as account deletion). */
  async checkCode(phone: string, code: string): Promise<void> {
    await this.matchCode(phone, code);
    await this.consumeCode(phone);
  }

  async checkRegistrationCode(phone: string, code: string): Promise<void> {
    await this.assertEnabled();
    await this.consume("otpVerifyPhone", phone);
    await this.checkCode(phone, code);
  }

  async verify(
    input: OtpVerifyInput,
    ctx: SessionContext,
  ): Promise<{ result: SignInResult; member: Member; isNewMember: boolean }> {
    await this.assertEnabled();
    const phone = normalisePhone(input.phone);
    await this.consume("otpVerifyPhone", phone);
    // The code is proven before anything about the number is revealed...
    await this.matchCode(phone, input.code);
    // ...but kept valid when a new member still has to pick an account type or accept the terms.
    const known = await this.db.member.findUnique({
      where: { phoneE164: phone },
      select: { id: true },
    });
    if (!known && !input.accountType)
      throw new DomainError("NEW_MEMBER_ACCOUNT_TYPE_REQUIRED");
    if (!known && !input.consents) throw new DomainError("CONSENT_REQUIRED");
    await this.consumeCode(phone);
    if (known && input.intent === "SIGNUP")
      throw new DomainError("ALREADY_REGISTERED");

    const { member, isNewMember } = await runInTransaction(
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: find-or-create must stay inside one serializable transaction
      async (tx) => {
        const existing = await tx.member.findUnique({
          where: { phoneE164: phone },
        });
        if (existing) {
          if (existing.role !== "member")
            throw new DomainError(
              "FORBIDDEN",
              undefined,
              "Staff accounts sign in with email and password",
            );
          if (input.accountType && existing.accountType !== input.accountType)
            throw new DomainError("ACCOUNT_TYPE_MISMATCH");
          const updated = existing.phoneVerifiedAt
            ? existing
            : await tx.member.update({
                where: { id: existing.id },
                data: { phoneVerifiedAt: new Date() },
              });
          return { member: updated, isNewMember: false };
        }
        if (!input.accountType)
          throw new DomainError("NEW_MEMBER_ACCOUNT_TYPE_REQUIRED");
        if (!input.consents) throw new DomainError("CONSENT_REQUIRED");
        const { firstName, lastName } = splitFullName(input.name);
        const created = await tx.member.create({
          data: {
            username: `tc_${crypto.randomBytes(6).toString("hex")}`,
            firstName,
            lastName,
            phoneE164: phone,
            phoneVerifiedAt: new Date(),
            role: "member",
            accountType: input.accountType,
            onboardingStep:
              input.accountType === "TALENT"
                ? "BASIC_DETAILS"
                : "COMPANY_PROFILE",
          },
        });
        await this.provisioning.provision(tx, created.id, input.accountType, {
          name: input.name,
          workEmail:
            input.accountType === "COMPANY" ? input.workEmail : undefined,
        });
        await this.consents.recordSignupConsents(
          tx,
          created.id,
          input.consents,
          ctx,
        );
        return { member: created, isNewMember: true };
      },
      { isolation: "Serializable" },
    );

    metrics.otpVerified.inc();
    this.telemetry.count("otp_verified");
    // 2FA applies after phone sign-in too (D4).
    const result = await this.auth.completeSignIn(
      member,
      { ...ctx, deviceId: input.deviceId },
      "phone",
    );
    if (isNewMember)
      await this.events.log("account.created", {
        member,
        ctx,
        detail: { via: "phone" },
      });
    return { result, member, isNewMember };
  }
}
