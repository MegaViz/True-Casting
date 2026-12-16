/**
 * Second factor for sign-in and for every sensitive action.
 *
 * One method at a time (D2): authenticator app (TOTP, RFC 6238, ±1 step, replay
 * protected) or an emailed code. Email is never a fallback for TOTP; recovery
 * codes are the only fallback. Sign-in returns a 10-minute single-use `mfaToken`
 * (JWT whose jti keys a Redis hash) instead of a session; POST /auth/mfa/verify
 * redeems it.
 *
 * Wrong codes are counted *before* they are checked (reserve before verify), both
 * per challenge (5) and per member in PostgreSQL (10, then a lock that escalates),
 * so parallel guesses cannot beat the limits.
 */
import { templateEmail } from "../../../shared/emails/job";
import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Member } from "@prisma/client";
import jwt from "jsonwebtoken";
import { verifySync } from "otplib";
import { envConfig } from "../../../config/env.validation";
import { project } from "../../../config/project";
import { decryptField } from "../../../core/crypto/field-encryption";
import { hmac } from "../../../core/crypto/hmac";
import { DomainError } from "../../../core/errors/domain-error";
import { PrismaService, type Tx } from "../../../core/prisma/prisma.service";
import { QueueService } from "../../../core/queue/queue.service";
import { RedisService } from "../../../core/redis/redis.service";
import Logger from "../../../shared/utils/logger.util";
import { comparePassword } from "../../../shared/utils/password.util";
import {
  type AuthEventContext,
  AuthEventsService,
} from "../events/auth-events.service";
import {
  type CodeBinding,
  CODE_TTL_SECONDS,
  EmailCodeService,
} from "./email-code.service";
import {
  FAILURES_BEFORE_LOCK,
  isNewRecoveryFormat,
  maskEmail,
  type MfaMethodName,
  mfaMethodOf,
  newRecoveryCode,
  normaliseRecoveryCode,
} from "./mfa.rules";

export const CHALLENGE_TTL_SECONDS = CODE_TTL_SECONDS;
const RECOVERY_CODES = 10;
const MFA_AUDIENCE = `${project.slug}-mfa`;

export interface ChallengeBody {
  mfaRequired: true;
  mfaToken: string;
  expiresIn: number;
  method: MfaMethodName;
  emailHint?: string;
  /** Seconds until another email can be requested. */
  resendAfter?: number;
}

export interface FactorInput {
  code?: string;
  recoveryCode?: string;
}

/** What a verified factor proved, for the audit trail. */
export type FactorKind = "totp" | "email" | "recovery";

/** TOTP verification results carry the matched time step (HOTP ones do not). */
const stepOf = (result: object): number | undefined =>
  "timeStep" in result && typeof result.timeStep === "number"
    ? result.timeStep
    : undefined;

export type RecoveryMatch =
  | { type: "row"; id: string }
  | { type: "legacy"; hash: string };

export const recoveryHash = (memberId: string, code: string): string =>
  hmac(`${memberId}|${normaliseRecoveryCode(code)}`, "mfa-recovery");

@Injectable()
export class MfaService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly emailCodes: EmailCodeService,
    private readonly events: AuthEventsService,
    private readonly queues: QueueService,
  ) {}

  private challengeKey(jti: string) {
    return this.redis.key("mfa", "challenge", jti);
  }

  // ------------------------------------------------------------------ challenge

  /** Starts the second step of a sign-in. EMAIL accounts get their first code now. */
  async createChallenge(
    member: Member,
    ctx: AuthEventContext = {},
  ): Promise<ChallengeBody> {
    const method = mfaMethodOf(member);
    if (!method) throw new DomainError("MFA_NOT_SETUP");
    const jti = crypto.randomUUID();
    const key = this.challengeKey(jti);
    await this.redis.cache
      .multi()
      .hset(key, {
        m: member.id,
        sv: String(member.sessionVersion),
        av: String(member.authVersion),
        x: method,
        a: "0",
      })
      .expire(key, CHALLENGE_TTL_SECONDS)
      .exec();
    const mfaToken = jwt.sign(
      { sub: member.id, jti },
      envConfig.JWT_ACCESS_SECRET,
      {
        algorithm: "HS256",
        audience: MFA_AUDIENCE,
        expiresIn: CHALLENGE_TTL_SECONDS,
      },
    );
    const body: ChallengeBody = {
      mfaRequired: true,
      mfaToken,
      expiresIn: CHALLENGE_TTL_SECONDS,
      method,
    };
    if (method === "EMAIL" && member.email && member.emailVerifiedAt) {
      // A reached send limit still leaves a usable challenge: resend later, or use a recovery code.
      const issued = await this.emailCodes.issue({
        key,
        replace: true,
        locale: member.locale,
        binding: this.loginBinding(member, jti),
      });
      body.emailHint = maskEmail(member.email);
      body.resendAfter = issued.resendAfterSeconds;
      if (issued.sent) await this.events.log("mfa.email_sent", { member, ctx });
    }
    await this.events.log("mfa.challenge", {
      member,
      ctx,
      detail: { method },
    });
    return body;
  }

  private loginBinding(
    member: Pick<Member, "id" | "email" | "authVersion">,
    jti: string,
  ): CodeBinding {
    return {
      purpose: "login",
      subject: jti,
      memberId: member.id,
      email: member.email ?? "",
      authVersion: member.authVersion,
    };
  }

  private parseChallenge(mfaToken: string): { memberId: string; jti: string } {
    const secrets = [
      envConfig.JWT_ACCESS_SECRET,
      envConfig.JWT_ACCESS_SECRET_PREVIOUS,
    ].filter((secret): secret is string => !!secret);
    for (const secret of secrets) {
      try {
        const payload = jwt.verify(mfaToken, secret, {
          algorithms: ["HS256"],
          audience: MFA_AUDIENCE,
        }) as { sub?: string; jti?: string };
        if (payload.sub && payload.jti)
          return { memberId: payload.sub, jti: payload.jti };
      } catch {
        // try the previous key, so a rotation does not break sign-ins in progress
      }
    }
    throw new DomainError("MFA_TOKEN_INVALID");
  }

  /** Replaces the emailed code of an open challenge. The old code stops working; attempts are kept. */
  async resendChallengeEmail(
    mfaToken: string,
    ctx: AuthEventContext,
  ): Promise<{ resendAfter: number; emailHint: string }> {
    const { memberId, jti } = this.parseChallenge(mfaToken);
    const member = await this.db.member.findUnique({ where: { id: memberId } });
    const stored = await this.redis.cache.hgetall(this.challengeKey(jti));
    if (
      !member ||
      stored.m !== memberId ||
      Number(stored.sv) !== member.sessionVersion ||
      Number(stored.av) !== member.authVersion
    )
      throw new DomainError("MFA_TOKEN_INVALID");
    if (mfaMethodOf(member) !== "EMAIL" || !member.email)
      throw new DomainError("MFA_METHOD_MISMATCH");
    const issued = await this.emailCodes.issue({
      key: this.challengeKey(jti),
      replace: true,
      locale: member.locale,
      binding: this.loginBinding(member, jti),
    });
    if (issued.expired) throw new DomainError("MFA_TOKEN_INVALID");
    if (!issued.sent)
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: issued.resendAfterSeconds,
      });
    await this.events.log("mfa.email_sent", { member, ctx });
    return {
      resendAfter: issued.resendAfterSeconds,
      emailHint: maskEmail(member.email),
    };
  }

  /**
   * Redeems the challenge with exactly one factor. Returns the versions the
   * challenge was issued at, which `issueSession` re-checks (S3).
   */
  async verifyChallenge(
    input: FactorInput & { mfaToken: string },
    ctx: AuthEventContext,
  ): Promise<{
    member: Member;
    expected: { sessionVersion: number; authVersion: number };
  }> {
    const { memberId, jti } = this.parseChallenge(input.mfaToken);
    const key = this.challengeKey(jti);
    // Counts the attempt, whatever the code turns out to be.
    const stored = await this.emailCodes.reserve(key);
    if (!stored || stored.m !== memberId)
      throw new DomainError("MFA_TOKEN_INVALID");
    const member = await this.db.member.findUnique({ where: { id: memberId } });
    const expected = {
      sessionVersion: Number(stored.sv),
      authVersion: Number(stored.av),
    };
    if (
      !member ||
      member.sessionVersion !== expected.sessionVersion ||
      member.authVersion !== expected.authVersion ||
      mfaMethodOf(member) !== stored.x
    )
      throw new DomainError("MFA_TOKEN_INVALID");

    const kind = await this.checkFactor(member, input, {
      ctx,
      emailCode: { stored, binding: this.loginBinding(member, jti) },
    });
    // Single use: only the request that deletes the key may proceed.
    if (!(await this.emailCodes.consume(key)))
      throw new DomainError("MFA_TOKEN_INVALID");
    await this.events.log("mfa.success", {
      member,
      ctx,
      detail: { factor: kind },
    });
    return { member, expected };
  }

  // ------------------------------------------------------------------ factor check

  /**
   * Checks one factor for `member`: lock first, then the factor, then clear or
   * count. `emailCode` is only needed for EMAIL accounts.
   */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one reviewed place for lock, factor and failure handling (auth layer rule 1)
  async checkFactor(
    member: Member,
    input: FactorInput,
    options: {
      ctx?: AuthEventContext;
      emailCode?: { stored: Record<string, string>; binding: CodeBinding };
    } = {},
  ): Promise<FactorKind> {
    const method = mfaMethodOf(member);
    if (!method) throw new DomainError("MFA_NOT_SETUP");
    const lock = await this.reserveAttempt(member.id);

    let kind: FactorKind | null = null;
    if (input.recoveryCode) {
      if (await this.consumeRecoveryCode(member.id, input.recoveryCode))
        kind = "recovery";
    } else if (input.code) {
      if (method === "TOTP") {
        if (await this.verifyTotp(member.id, input.code)) kind = "totp";
      } else if (
        options.emailCode &&
        this.emailCodes.matches(
          options.emailCode.stored,
          options.emailCode.binding,
          input.code,
        )
      ) {
        kind = "email";
      }
    }

    if (!kind) {
      await this.events.log("mfa.failed", {
        member,
        ctx: options.ctx,
        detail: { method },
      });
      if (lock.lockedNow) await this.notifyLocked(member, options.ctx);
      throw new DomainError("MFA_CODE_INVALID");
    }
    await this.clearLock(member.id);
    if (kind === "recovery")
      await this.events.log("mfa.recovery_used", {
        member,
        ctx: options.ctx,
      });
    return kind;
  }

  // ------------------------------------------------------------------ lockout (4.5)

  /**
   * Counts this attempt in PostgreSQL before the factor is checked. At 10
   * failures the account locks (15 min, 1 h, 4 h, 24 h); a parallel burst can
   * therefore never run more than 10 checks per lock.
   */
  async reserveAttempt(memberId: string): Promise<{ lockedNow: boolean }> {
    const rows = await this.db.$queryRaw<{ locked_now: boolean }[]>`
      UPDATE "Member" SET
        mfa_failed_count = CASE WHEN mfa_failed_count + 1 >= ${FAILURES_BEFORE_LOCK}::int
          THEN 0 ELSE mfa_failed_count + 1 END,
        mfa_locked_until = CASE WHEN mfa_failed_count + 1 >= ${FAILURES_BEFORE_LOCK}::int
          THEN now() + make_interval(mins => (ARRAY[15, 60, 240, 1440])[LEAST(mfa_lock_level, 3) + 1])
          ELSE mfa_locked_until END,
        mfa_lock_level = CASE WHEN mfa_failed_count + 1 >= ${FAILURES_BEFORE_LOCK}::int
          THEN LEAST(mfa_lock_level + 1, 3) ELSE mfa_lock_level END
      WHERE id = ${memberId}::uuid
        AND (mfa_locked_until IS NULL OR mfa_locked_until <= now())
      RETURNING (mfa_locked_until IS NOT NULL AND mfa_locked_until > now()) AS locked_now`;
    if (rows.length === 0) {
      const member = await this.db.member.findUnique({
        where: { id: memberId },
        select: { mfaLockedUntil: true },
      });
      const seconds = member?.mfaLockedUntil
        ? Math.max(
            1,
            Math.ceil((member.mfaLockedUntil.getTime() - Date.now()) / 1000),
          )
        : 60;
      throw new DomainError("MFA_LOCKED", { retryAfterSeconds: seconds });
    }
    return { lockedNow: rows[0]?.locked_now === true };
  }

  async clearLock(memberId: string): Promise<void> {
    await this.db.$executeRaw`
      UPDATE "Member" SET mfa_failed_count = 0, mfa_lock_level = 0, mfa_locked_until = NULL
      WHERE id = ${memberId}::uuid
        AND (mfa_failed_count > 0 OR mfa_lock_level > 0 OR mfa_locked_until IS NOT NULL)`;
  }

  /** The owner is told: someone has their first factor. */
  async notifyLocked(member: Member, ctx?: AuthEventContext): Promise<void> {
    await this.events.log("mfa.locked", { member, ctx });
    if (!member.email) return;
    await this.queues
      .add(
        "auth.email",
        templateEmail(
          "security_alert",
          member.email,
          { variant: "mfa_locked", occurredAt: new Date().toISOString() },
          { locale: member.locale },
        ),
      )
      .catch((error: unknown) => Logger.error("Lock notice not queued", error));
  }

  // ------------------------------------------------------------------ TOTP

  /** TOTP with ±1 step tolerance; a step is accepted at most once. */
  async verifyTotp(memberId: string, code: string): Promise<boolean> {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: {
        mfaTotpSecretEnc: true,
        mfaLastTimeStep: true,
        mfaMethod: true,
        mfaEnabledAt: true,
      },
    });
    if (!member?.mfaTotpSecretEnc || mfaMethodOf(member) !== "TOTP")
      return false;
    const step = this.matchTotp(
      decryptField(member.mfaTotpSecretEnc),
      code,
      member.mfaLastTimeStep,
    );
    if (step === null) return false;
    // Conditional update makes concurrent replays of the same code lose.
    const claimed = await this.db.member.updateMany({
      where: {
        id: memberId,
        OR: [{ mfaLastTimeStep: null }, { mfaLastTimeStep: { lt: step } }],
      },
      data: { mfaLastTimeStep: step },
    });
    return claimed.count === 1;
  }

  /** The matched time step, or null. Never throws: a bad server clock must not be a 500 (S9). */
  matchTotp(
    secret: string,
    code: string,
    afterStep: number | null,
  ): number | null {
    try {
      const result = verifySync({
        secret,
        token: code,
        epochTolerance: 30,
        ...(afterStep !== null ? { afterTimeStep: afterStep } : {}),
      });
      return result.valid ? (stepOf(result) ?? null) : null;
    } catch (error) {
      // The stored step is ahead of this server's clock by more than the window
      // (clock moved back, or drift between hosts).
      Logger.security("TOTP check failed: server clock may be wrong", {
        name: error instanceof Error ? error.name : "unknown",
      });
      return null;
    }
  }

  // ------------------------------------------------------------------ recovery codes

  /** Replaces every recovery code. Run inside the caller's transaction; returns the new codes once. */
  async replaceRecoveryCodes(tx: Tx, memberId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
    await tx.mfaRecoveryCode.deleteMany({ where: { memberId } });
    await tx.mfaRecoveryCode.createMany({
      data: codes.map((code) => ({
        memberId,
        codeHash: recoveryHash(memberId, code),
      })),
    });
    // Old staff codes (Argon2, stored as an array) end here.
    await tx.member.update({
      where: { id: memberId },
      data: { mfaRecoveryHashes: [] },
    });
    return codes;
  }

  async recoveryCodesLeft(memberId: string): Promise<number> {
    const [fresh, legacy] = await Promise.all([
      this.db.mfaRecoveryCode.count({ where: { memberId, usedAt: null } }),
      this.db.member.findUnique({
        where: { id: memberId },
        select: { mfaRecoveryHashes: true },
      }),
    ]);
    return fresh + (legacy?.mfaRecoveryHashes.length ?? 0);
  }

  /** Finds an unused recovery code without consuming it. */
  async findRecoveryCode(
    memberId: string,
    code: string,
  ): Promise<RecoveryMatch | null> {
    if (isNewRecoveryFormat(code)) {
      const row = await this.db.mfaRecoveryCode.findFirst({
        where: {
          memberId,
          codeHash: recoveryHash(memberId, code),
          usedAt: null,
        },
        select: { id: true },
      });
      return row ? { type: "row", id: row.id } : null;
    }
    // Legacy Argon2 codes, issued before the per-code table existed.
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: { mfaRecoveryHashes: true },
    });
    const normalized = code.trim().toUpperCase();
    for (const hash of member?.mfaRecoveryHashes ?? []) {
      if (await comparePassword(normalized, hash))
        return { type: "legacy", hash };
    }
    return null;
  }

  /**
   * One row per code (S5): two different codes used at once are both consumed,
   * none restored. The same code twice: one wins (conditional update). Legacy
   * codes remove that single array entry, guarded by its old value.
   */
  async consumeRecoveryMatch(
    db: Tx | PrismaService,
    memberId: string,
    match: RecoveryMatch,
  ): Promise<boolean> {
    if (match.type === "row") {
      const used = await db.mfaRecoveryCode.updateMany({
        where: { id: match.id, memberId, usedAt: null },
        data: { usedAt: new Date() },
      });
      return used.count === 1;
    }
    const removed = await db.$executeRaw`
      UPDATE "Member" SET mfa_recovery_hashes = array_remove(mfa_recovery_hashes, ${match.hash})
      WHERE id = ${memberId}::uuid AND ${match.hash} = ANY(mfa_recovery_hashes)`;
    return removed === 1;
  }

  async consumeRecoveryCode(memberId: string, code: string): Promise<boolean> {
    const match = await this.findRecoveryCode(memberId, code);
    return match ? this.consumeRecoveryMatch(this.db, memberId, match) : false;
  }

  /**
   * Password reset of an account with 2FA (D3): the emailed link plus a TOTP or
   * recovery code. An emailed code does not count. A recovery code is only
   * *found* here; the reset transaction consumes it.
   */
  async checkResetFactor(
    member: Member,
    input: FactorInput,
    ctx?: AuthEventContext,
  ): Promise<{ kind: "totp" } | { kind: "recovery"; match: RecoveryMatch }> {
    const lock = await this.reserveAttempt(member.id);
    let result:
      | { kind: "totp" }
      | { kind: "recovery"; match: RecoveryMatch }
      | null = null;
    if (input.recoveryCode) {
      const match = await this.findRecoveryCode(member.id, input.recoveryCode);
      if (match) result = { kind: "recovery", match };
    } else if (
      input.code &&
      mfaMethodOf(member) === "TOTP" &&
      (await this.verifyTotp(member.id, input.code))
    ) {
      result = { kind: "totp" };
    }
    if (!result) {
      await this.events.log("mfa.failed", {
        member,
        ctx,
        detail: { method: mfaMethodOf(member), flow: "reset" },
      });
      if (lock.lockedNow) await this.notifyLocked(member, ctx);
      throw new DomainError("MFA_CODE_INVALID");
    }
    await this.clearLock(member.id);
    return result;
  }
}
