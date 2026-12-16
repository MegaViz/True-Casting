/**
 * Managing two-factor authentication and proving who is calling (re-authentication).
 *
 * Every change (enable, switch, new codes, disable, email change) runs in one
 * transaction that locks the member row first (T9), raises `authVersion`
 * (which kills open challenges, setups and codes), ends every *other* session
 * and keeps the caller's own (D10). The active method stays in force until a
 * confirm succeeds: pending setup state lives only in Redis.
 */
import { Injectable } from "@nestjs/common";
import type { Member } from "@prisma/client";
import { generateSecret, generateURI } from "otplib";
import type { AuthUser } from "../../../common/auth/auth-user";
import { envConfig } from "../../../config/env.validation";
import { project } from "../../../config/project";
import { FeatureFlagsService } from "../../../core/config/feature-flags.service";
import { SecurityPolicyService } from "../../../core/config/security-policy.service";
import {
  decryptField,
  encryptField,
} from "../../../core/crypto/field-encryption";
import { DomainError } from "../../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../../core/prisma/prisma.service";
import { RedisService } from "../../../core/redis/redis.service";
import { SessionService } from "../../../core/session/session.service";
import { comparePassword } from "../../../shared/utils/password.util";
import { AuthService } from "../auth.service";
import type { ReauthDto } from "../dto/auth.dto";
import {
  type AuthEventContext,
  AuthEventsService,
} from "../events/auth-events.service";
import { GoogleAuthService } from "../google/google-auth.service";
import {
  type CodeBinding,
  CODE_TTL_SECONDS,
  EmailCodeService,
} from "../mfa/email-code.service";
import {
  allowedMethods,
  isMfaMandatory,
  maskEmail,
  type MfaMethodName,
  mfaMethodOf,
  staffMfaState,
} from "../mfa/mfa.rules";
import { MfaService } from "../mfa/mfa.service";
import { OtpService } from "../otp/otp.service";
import { isReauthFresh, markReauthed } from "../reauth/reauth.keys";

const SETUP_TTL_SECONDS = 600;

export interface SecurityOverview {
  method: MfaMethodName | null;
  emailMasked: string | null;
  recoveryCodesLeft: number;
  allowedMethods: MfaMethodName[];
  /** 2FA is mandatory for this account; it cannot be turned off. */
  required: boolean;
  /** Staff who must still enrol. */
  enrolmentRequired: boolean;
  /** The member may start enrolment (members need the `memberMfa` flag). */
  canEnrol: boolean;
  /** Which primary factor re-authentication asks for. */
  reauthFactors: {
    primary: "password" | "sms" | "google";
    second: MfaMethodName | null;
  };
  reauthFresh: boolean;
  lockedUntil: string | null;
  hasPassword: boolean;
}

@Injectable()
export class SecurityService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly mfa: MfaService,
    private readonly emailCodes: EmailCodeService,
    private readonly events: AuthEventsService,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly google: GoogleAuthService,
    private readonly policy: SecurityPolicyService,
    private readonly flags: FeatureFlagsService,
  ) {}

  private setupKey(memberId: string) {
    return this.redis.key("mfa", "setup", memberId);
  }

  private reauthCodeKey(sid: string) {
    return this.redis.key("reauth", "code", sid);
  }

  private async member(id: string): Promise<Member> {
    const member = await this.db.member.findUnique({ where: { id } });
    if (!member) throw new DomainError("SESSION_INVALID");
    return member;
  }

  // ------------------------------------------------------------------ overview

  async overview(user: AuthUser): Promise<SecurityOverview> {
    const [member, policy, memberMfa] = await Promise.all([
      this.member(user.id),
      this.policy.get(),
      this.flags.isEnabled("memberMfa"),
    ]);
    const method = mfaMethodOf(member);
    const required = isMfaMandatory(user, policy, envConfig.STAFF_MFA_REQUIRED);
    return {
      method,
      emailMasked:
        member.email && member.emailVerifiedAt ? maskEmail(member.email) : null,
      recoveryCodesLeft: method ? await this.mfa.recoveryCodesLeft(user.id) : 0,
      allowedMethods: allowedMethods(user.role),
      required,
      enrolmentRequired:
        user.role !== "member" &&
        staffMfaState(user, policy, envConfig.STAFF_MFA_REQUIRED) === "enrol",
      canEnrol: user.role !== "member" || memberMfa || method !== null,
      reauthFactors: {
        primary: member.passwordHash
          ? "password"
          : member.phoneE164
            ? "sms"
            : "google",
        second: method,
      },
      reauthFresh: await isReauthFresh(this.redis, {
        sid: user.sid,
        sessionVersion: member.sessionVersion,
        authVersion: member.authVersion,
      }),
      lockedUntil:
        member.mfaLockedUntil && member.mfaLockedUntil > new Date()
          ? member.mfaLockedUntil.toISOString()
          : null,
      hasPassword: !!member.passwordHash,
    };
  }

  // ------------------------------------------------------------------ re-authentication (4.6)

  /** Proves a primary factor and, with 2FA on, the second factor or a recovery code. */
  async reauth(user: AuthUser, input: ReauthDto, ctx: AuthEventContext) {
    const member = await this.member(user.id);
    try {
      await this.proveCurrentMember(member, user, input, ctx);
    } catch (error) {
      await this.events.log("reauth.failed", { member, ctx });
      throw error;
    }
    await markReauthed(
      this.redis,
      user.sid,
      member.sessionVersion,
      member.authVersion,
    );
    await this.events.log("reauth.success", { member, ctx });
    return { reauthFresh: true };
  }

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: primary then second factor stay together so no branch can skip one (auth layer rule 1)
  private async proveCurrentMember(
    member: Member,
    user: AuthUser,
    input: ReauthDto,
    ctx: AuthEventContext,
  ): Promise<void> {
    // Primary: password if there is one, else the SMS code, else Google.
    if (member.passwordHash) {
      if (
        !input.password ||
        !(await comparePassword(input.password, member.passwordHash))
      )
        throw new DomainError("VALIDATION_ERROR", {
          password: "The password is incorrect",
        });
    } else if (member.phoneE164) {
      if (!input.smsCode) throw new DomainError("OTP_INVALID");
      await this.otp.checkCode(member.phoneE164, input.smsCode);
    } else {
      if (!input.googleIdToken) throw new DomainError("GOOGLE_TOKEN_INVALID");
      await this.google.confirm(member.id, input.googleIdToken);
    }

    const method = mfaMethodOf(member);
    if (!method) return;
    if (!input.code && !input.recoveryCode)
      throw new DomainError("MFA_CODE_INVALID");
    if (method === "EMAIL" && input.code) {
      const key = this.reauthCodeKey(user.sid);
      const stored = await this.emailCodes.reserve(key);
      if (!stored || Number(stored.av) !== member.authVersion)
        throw new DomainError("MFA_CODE_INVALID");
      await this.mfa.checkFactor(member, input, {
        ctx,
        emailCode: {
          stored,
          binding: this.binding("reauth", user.sid, member),
        },
      });
      await this.emailCodes.consume(key);
      return;
    }
    await this.mfa.checkFactor(member, input, { ctx });
  }

  /** Sends the code an EMAIL account needs to re-authenticate. */
  async sendReauthEmailCode(user: AuthUser) {
    const member = await this.member(user.id);
    if (mfaMethodOf(member) !== "EMAIL" || !member.email)
      throw new DomainError("MFA_METHOD_MISMATCH");
    const key = this.reauthCodeKey(user.sid);
    const binding = this.binding("reauth", user.sid, member);
    let issued = await this.emailCodes.issue({
      key,
      binding,
      locale: member.locale,
      replace: true,
    });
    if (issued.expired)
      issued = await this.emailCodes.issue({
        key,
        binding,
        locale: member.locale,
        extra: { av: String(member.authVersion) },
      });
    if (!issued.sent)
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: issued.resendAfterSeconds,
      });
    await this.redis.cache.hset(key, { av: String(member.authVersion) });
    return {
      expiresIn: CODE_TTL_SECONDS,
      resendAfter: issued.resendAfterSeconds,
      emailHint: maskEmail(member.email),
    };
  }

  private binding(
    purpose: CodeBinding["purpose"],
    subject: string,
    member: Pick<Member, "id" | "email" | "authVersion">,
  ): CodeBinding {
    return {
      purpose,
      subject,
      memberId: member.id,
      email: member.email ?? "",
      authVersion: member.authVersion,
    };
  }

  // ------------------------------------------------------------------ enrolment

  private async assertMayManage(
    user: AuthUser,
    member: Member,
    method: MfaMethodName,
  ): Promise<void> {
    if (member.status === "SUSPENDED")
      throw new DomainError("ACCOUNT_SUSPENDED", {
        reason: member.statusReason,
      });
    if (!allowedMethods(user.role).includes(method))
      throw new DomainError("MFA_METHOD_NOT_ALLOWED");
    // A new member enrolment waits for the app version that understands challenges (D7).
    if (
      user.role === "member" &&
      !mfaMethodOf(member) &&
      !(await this.flags.isEnabled("memberMfa"))
    )
      throw new DomainError("FORBIDDEN", undefined, "Not available yet");
  }

  /** Starts authenticator enrolment (first time, a new device, or switching from EMAIL). */
  async startTotpSetup(user: AuthUser) {
    const member = await this.member(user.id);
    await this.assertMayManage(user, member, "TOTP");
    const secret = generateSecret();
    const key = this.setupKey(user.id);
    await this.redis.cache
      .multi()
      .del(key)
      .hset(key, {
        x: "TOTP",
        s: encryptField(secret),
        av: String(member.authVersion),
        sid: user.sid,
        a: "0",
      })
      .expire(key, SETUP_TTL_SECONDS)
      .exec();
    return {
      secret,
      otpauthUri: generateURI({
        issuer: project.name,
        label: member.email ?? member.username,
        secret,
      }),
    };
  }

  /** Starts email-code enrolment: a code goes to the verified account address. */
  async startEmailSetup(user: AuthUser) {
    const member = await this.member(user.id);
    await this.assertMayManage(user, member, "EMAIL");
    if (!member.email || !member.emailVerifiedAt)
      throw new DomainError("EMAIL_REQUIRED");
    const key = this.setupKey(user.id);
    const binding = this.binding("setup", user.sid, member);
    const extra = {
      x: "EMAIL",
      av: String(member.authVersion),
      sid: user.sid,
    };
    // A second start replaces the code, keeps the attempt counter.
    let issued = await this.emailCodes.issue({
      key,
      binding,
      locale: member.locale,
      replace: true,
    });
    if (issued.expired)
      issued = await this.emailCodes.issue({
        key,
        binding,
        locale: member.locale,
        extra: { ...extra, a: "0" },
        ttlSeconds: SETUP_TTL_SECONDS,
      });
    if (!issued.sent)
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: issued.resendAfterSeconds,
      });
    return {
      emailHint: maskEmail(member.email),
      resendAfter: issued.resendAfterSeconds,
      expiresIn: SETUP_TTL_SECONDS,
    };
  }

  /** Confirms the pending setup with its first code; returns the new recovery codes once. */
  async confirmSetup(
    user: AuthUser,
    method: MfaMethodName,
    code: string,
    ctx: AuthEventContext,
  ): Promise<{ recoveryCodes: string[] }> {
    const key = this.setupKey(user.id);
    // Counts the attempt before the code is looked at.
    const stored = await this.emailCodes.reserve(key);
    if (!stored || stored.x !== method || stored.sid !== user.sid)
      throw new DomainError("MFA_SETUP_EXPIRED");
    const member = await this.member(user.id);
    if (Number(stored.av) !== member.authVersion)
      throw new DomainError("MFA_SETUP_EXPIRED");

    const lock = await this.mfa.reserveAttempt(member.id);
    let step: number | null = null;
    let valid = false;
    if (method === "TOTP") {
      step = this.mfa.matchTotp(decryptField(stored.s ?? ""), code, null);
      valid = step !== null;
    } else {
      valid = this.emailCodes.matches(
        stored,
        this.binding("setup", user.sid, member),
        code,
      );
    }
    if (!valid) {
      await this.events.log("mfa.failed", {
        member,
        ctx,
        detail: { flow: "setup", method },
      });
      if (lock.lockedNow) await this.mfa.notifyLocked(member, ctx);
      throw new DomainError("MFA_CODE_INVALID");
    }
    await this.mfa.clearLock(member.id);
    // Only the request that deletes the pending setup may apply it.
    if (!(await this.emailCodes.consume(key)))
      throw new DomainError("MFA_SETUP_EXPIRED");

    const previous = mfaMethodOf(member);
    const recoveryCodes = await this.applyChange(
      user,
      Number(stored.av),
      ctx,
      async (tx, locked) => {
        await tx.member.update({
          where: { id: member.id },
          data: {
            mfaMethod: method,
            mfaTotpSecretEnc: method === "TOTP" ? (stored.s ?? null) : null,
            mfaEnabledAt: locked.mfaEnabledAt ?? new Date(),
            mfaLastTimeStep: method === "TOTP" ? step : null,
          },
        });
        const codes = await this.mfa.replaceRecoveryCodes(tx, member.id);
        await this.events.record(
          tx,
          previous ? "mfa.switched" : "mfa.enabled",
          {
            member,
            ctx,
            detail: { method, from: previous },
          },
        );
        return codes;
      },
    );
    return { recoveryCodes };
  }

  // ------------------------------------------------------------------ recovery codes and disable

  async newRecoveryCodes(user: AuthUser, ctx: AuthEventContext) {
    const member = await this.member(user.id);
    if (!mfaMethodOf(member)) throw new DomainError("MFA_NOT_SETUP");
    const recoveryCodes = await this.applyChange(
      user,
      member.authVersion,
      ctx,
      async (tx) => {
        const codes = await this.mfa.replaceRecoveryCodes(tx, member.id);
        await this.events.record(tx, "mfa.codes_regenerated", { member, ctx });
        return codes;
      },
    );
    return { recoveryCodes };
  }

  async disable(user: AuthUser, ctx: AuthEventContext) {
    const member = await this.member(user.id);
    const method = mfaMethodOf(member);
    if (!method) throw new DomainError("MFA_NOT_SETUP");
    if (
      isMfaMandatory(
        user,
        await this.policy.get(),
        envConfig.STAFF_MFA_REQUIRED,
      )
    )
      throw new DomainError("MFA_REQUIRED_BY_POLICY");
    await this.applyChange(user, member.authVersion, ctx, async (tx) => {
      await tx.member.update({
        where: { id: member.id },
        data: {
          mfaMethod: null,
          mfaTotpSecretEnc: null,
          mfaEnabledAt: null,
          mfaLastTimeStep: null,
          mfaRecoveryHashes: [],
          mfaFailedCount: 0,
          mfaLockLevel: 0,
          mfaLockedUntil: null,
        },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { memberId: member.id } });
      await this.events.record(tx, "mfa.disabled", {
        member,
        ctx,
        detail: { from: method },
      });
    });
    return { method: null };
  }

  /**
   * The shared tail of every 2FA change: lock the member first, refuse if
   * `authVersion` moved (another tab, an admin reset), run the change, raise
   * `authVersion`, end the other sessions. The caller's own session stays (D10)
   * and gets a fresh re-authentication proof for the new version.
   */
  private async applyChange<T>(
    user: AuthUser,
    expectedAuthVersion: number,
    ctx: AuthEventContext,
    change: (
      tx: Parameters<Parameters<typeof runInTransaction>[0]>[0],
      locked: Member,
    ) => Promise<T>,
  ): Promise<T> {
    const result = await runInTransaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${user.id}::uuid FOR UPDATE`;
      const locked = await tx.member.findUniqueOrThrow({
        where: { id: user.id },
      });
      if (locked.authVersion !== expectedAuthVersion)
        throw new DomainError("MFA_SETUP_EXPIRED");
      const value = await change(tx, locked);
      const updated = await tx.member.update({
        where: { id: user.id },
        data: { authVersion: { increment: 1 } },
        select: { authVersion: true, sessionVersion: true },
      });
      await tx.refreshToken.updateMany({
        where: {
          memberId: user.id,
          revokedAt: null,
          NOT: { family: user.sid },
        },
        data: { revokedAt: new Date() },
      });
      return { value, ...updated, locked };
    });
    await this.sessions.revokeOthers(user.id, user.sid);
    await this.sessions.refreshMember(user.id);
    await markReauthed(
      this.redis,
      user.sid,
      result.sessionVersion,
      result.authVersion,
    );
    await this.auth.sendNotice(result.locked, "mfa_changed");
    return result.value;
  }
}
