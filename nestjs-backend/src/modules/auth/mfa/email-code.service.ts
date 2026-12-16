/**
 * Emailed 6-digit codes for EMAIL two-factor: sign-in, enrolment, re-authentication
 * and email change. A code is bound (keyed hash) to its purpose, subject (challenge,
 * session or new address), member, address and `authVersion`, so it fails anywhere else.
 *
 * Reserve before verify: one Lua script counts the attempt and refuses once the
 * limit is passed, so parallel guesses cannot beat the limit. A missing key is always
 * a refusal (Redis may evict keys, T6). The code is never logged or returned.
 */
import { templateEmail } from "../../../shared/emails/job";
import { Injectable } from "@nestjs/common";
import type { Locale } from "@prisma/client";
import {
  hmac,
  randomNumericCode,
  safeEqualHex,
} from "../../../core/crypto/hmac";
import { QueueService } from "../../../core/queue/queue.service";
import { RateLimiterService } from "../../../core/rate-limit/rate-limiter.service";
import { RedisService } from "../../../core/redis/redis.service";

export type CodePurpose = "login" | "setup" | "reauth" | "email";

export const CODE_TTL_SECONDS = 600;
export const MAX_CODE_ATTEMPTS = 5;

export interface CodeBinding {
  purpose: CodePurpose;
  /** Challenge id, session id or the new address. */
  subject: string;
  memberId: string;
  email: string;
  authVersion: number;
}

const RESERVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return false end
local a = redis.call('HINCRBY', KEYS[1], 'a', 1)
if a > tonumber(ARGV[1]) then
  redis.call('DEL', KEYS[1])
  return false
end
return redis.call('HGETALL', KEYS[1])`;

const REPLACE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
redis.call('HSET', KEYS[1], 'h', ARGV[1])
return 1`;

export const codeHash = (b: CodeBinding, code: string): string =>
  hmac(
    `${b.purpose}|${b.subject}|${b.memberId}|${b.email}|${b.authVersion}|${code}`,
    "auth-code",
  );

@Injectable()
export class EmailCodeService {
  constructor(
    private readonly redis: RedisService,
    private readonly limiter: RateLimiterService,
    private readonly queues: QueueService,
  ) {}

  /**
   * Creates (or, with `replace`, re-keys) the code under `key` and queues the
   * email. `sent` is false when the send limit is reached; the caller decides
   * whether that is an error. Resending keeps the attempt counter.
   */
  async issue(options: {
    key: string;
    binding: CodeBinding;
    locale: Locale;
    extra?: Record<string, string>;
    replace?: boolean;
    ttlSeconds?: number;
    /** Count against the 2FA send limit (default). Email change has its own route limit. */
    limited?: boolean;
  }): Promise<{ sent: boolean; resendAfterSeconds: number; expired: boolean }> {
    const { key, binding } = options;
    const ttl = options.ttlSeconds ?? CODE_TTL_SECONDS;
    // A resend into a key that is gone burns no send quota: the caller starts again.
    if (options.replace && (await this.redis.cache.exists(key)) === 0)
      return { sent: false, resendAfterSeconds: 0, expired: true };
    const limit =
      options.limited === false
        ? { allowed: true, retryAfterMs: 0 }
        : await this.limiter.consume("mfaEmailSend", binding.memberId);
    if (!limit.allowed) {
      return {
        sent: false,
        resendAfterSeconds: Math.max(1, Math.ceil(limit.retryAfterMs / 1000)),
        expired: false,
      };
    }
    const code = randomNumericCode();
    const h = codeHash(binding, code);
    if (options.replace) {
      const replaced = await this.redis.cache.eval(REPLACE_LUA, 1, key, h);
      if (replaced !== 1)
        return { sent: false, resendAfterSeconds: 0, expired: true };
    } else {
      await this.redis.cache
        .multi()
        .hset(key, { ...(options.extra ?? {}), h, a: "0" })
        .expire(key, ttl)
        .exec();
    }
    const purpose = binding.purpose === "login" ? "login_code" : "confirm_code";
    await this.queues.add(
      "auth.email",
      templateEmail(
        "otp",
        binding.email,
        { purpose, minutes: Math.round(ttl / 60) },
        {
          locale: options.locale,
          secrets: { code },
          // A retried job must never deliver a dead code.
          notAfter: Date.now() + ttl * 1000,
        },
      ),
    );
    return { sent: true, resendAfterSeconds: 30, expired: false };
  }

  /** Counts one attempt and returns the stored hash, or null (missing, expired or over the limit). */
  async reserve(key: string): Promise<Record<string, string> | null> {
    const reply = (await this.redis.cache.eval(
      RESERVE_LUA,
      1,
      key,
      MAX_CODE_ATTEMPTS,
    )) as string[] | false | null;
    if (!reply) return null;
    const fields: Record<string, string> = {};
    for (let i = 0; i + 1 < reply.length; i += 2)
      fields[String(reply[i])] = String(reply[i + 1]);
    return fields;
  }

  matches(
    stored: Record<string, string>,
    binding: CodeBinding,
    code: string,
  ): boolean {
    return !!stored.h && safeEqualHex(stored.h, codeHash(binding, code));
  }

  /** Only the request that deletes the key may continue (single use). */
  async consume(key: string): Promise<boolean> {
    return (await this.redis.cache.del(key)) === 1;
  }
}
