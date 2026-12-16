/**
 * Authentication business logic: email/password registration and sign-in
 * with lockout, refresh-token rotation with reuse detection, email
 * verification and password reset. Extended (not rewritten) in Phase 1 for
 * account status, mobile token transport, staff MFA and idle timeouts.
 * HTTP concerns live in auth.controller.ts.
 */
import { templateEmail } from "../../shared/emails/job";
import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Member } from "@prisma/client";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import { encryptField, decryptField } from "../../core/crypto/field-encryption";
import { hmac } from "../../core/crypto/hmac";
import type { ErrorCode } from "../../core/errors/codes";
import { DomainError } from "../../core/errors/domain-error";
import { QueueService } from "../../core/queue/queue.service";
import { RateLimiterService } from "../../core/rate-limit/rate-limiter.service";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";
import { SessionService } from "../../core/session/session.service";
import {
  clearRefreshCookie,
  type CookieTarget,
  getRefreshTokenFromContext,
  type IssuedSession,
  issueSession,
  mintAccessToken,
  type SessionContext,
} from "../../shared/utils/auth-session.util";
import {
  createOpaqueToken,
  hashToken,
} from "../../shared/utils/auth-token.util";
import Logger from "../../shared/utils/logger.util";
import {
  comparePassword,
  hashPassword,
  verifyAndRehash,
} from "../../shared/utils/password.util";
import { ProvisioningService } from "../accounts/provisioning.service";
import {
  type AuthEventContext,
  AuthEventsService,
  identifierHash,
} from "./events/auth-events.service";
import { type ChallengeBody, MfaService } from "./mfa/mfa.service";
import { mfaMethodOf } from "./mfa/mfa.rules";
import { markReauthed } from "./reauth/reauth.keys";

const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
// A refresh token presented again this soon after rotating is a benign race
// (duplicate tab, lost response), not theft.
const ROTATION_GRACE_MS = 10_000;
// Lockout is keyed on (account, IP) so an attacker cannot lock the owner out (G19);
// a much higher per-account ceiling still caps distributed guessing.
const LOCK_BASE_SECONDS = 60;
const ACCOUNT_FAILURE_CEILING = 50;
const ACCOUNT_FAILURE_WINDOW_SECONDS = 3_600;

// Verified against when the account does not exist, so response time does not
// reveal whether an identifier is registered.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => {
  dummyHash ??= hashPassword(crypto.randomBytes(16).toString("hex"));
  return dummyHash;
};

const frontendUrl = () => envConfig.FRONTEND_URL || project.url;
const normalizeEmail = (email: string) => email.trim().toLowerCase();

export interface SignUpInput {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
  /** Convenience: "First Last", used when firstName/lastName are absent. */
  name?: string;
  username?: string;
}

export type SignInResult =
  | { kind: "session"; member: Member; session: IssuedSession }
  | ({ kind: "mfa" } & ChallengeBody);

/** Which first factor proved the member; recorded with the sign-in. */
export type FirstFactor = "password" | "phone" | "google";

function resolveNames(input: SignUpInput): {
  firstName: string;
  lastName: string;
} {
  if (input.firstName?.trim()) {
    return {
      firstName: input.firstName.trim(),
      lastName: input.lastName?.trim() ?? "",
    };
  }
  const [first, ...rest] = (input.name?.trim() || "").split(/\s+/);
  return {
    firstName: first || normalizeEmail(input.email).split("@")[0] || "User",
    lastName: rest.join(" "),
  };
}

/** Lower-case usernames (G18) so the plain unique index serves lookups. */
export async function uniqueUsername(
  db: PrismaService,
  preferred: string | undefined,
  fallbackBase: string,
) {
  const sanitize = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "")
      .slice(0, 30);
  let base = sanitize(preferred || fallbackBase || "user");
  if (base.length < 3) base = `${base}user`.slice(0, 30);

  let candidate = base;
  for (let suffix = 1; suffix < 50; suffix += 1) {
    const taken = await db.member.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
    candidate = `${base.slice(0, 30 - String(suffix).length)}${suffix}`;
  }
  return `${base.slice(0, 20)}${crypto.randomInt(10_000, 99_999)}`;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly sessions: SessionService,
    private readonly provisioning: ProvisioningService,
    private readonly mfa: MfaService,
    private readonly events: AuthEventsService,
    private readonly queues: QueueService,
    private readonly limiter: RateLimiterService,
  ) {}

  /** Creates the one-time verification token and emails the link. */
  private async sendVerification(member: Member): Promise<boolean> {
    if (!member.email) return false;
    const rawToken = createOpaqueToken();
    await this.db.$transaction([
      this.db.emailVerificationToken.deleteMany({
        where: { memberId: member.id, usedAt: null },
      }),
      this.db.emailVerificationToken.create({
        data: {
          memberId: member.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
        },
      }),
    ]);
    // Queued on `auth` (retries, isolated from bursts) instead of sent inside the request.
    await this.queues.add(
      "auth.email",
      templateEmail(
        "verify_email",
        member.email,
        { firstName: member.firstName || undefined },
        {
          locale: member.locale,
          secrets: {
            link: `${frontendUrl()}/auth/verify-email?token=${encodeURIComponent(rawToken)}`,
          },
          notAfter: Date.now() + EMAIL_VERIFICATION_TTL_MS,
        },
      ),
    );
    return true;
  }

  /** Username availability only. An email oracle would enumerate accounts (the sign-up form handles EMAIL_TAKEN). */
  async checkAvailability(input: { username?: string }) {
    const username = input.username?.trim().toLowerCase();
    if (!username) throw new DomainError("ERROR");
    const match = await this.db.member.findUnique({
      where: { username },
      select: { id: true },
    });
    return { username: { available: !match } };
  }

  /**
   * Registers a company member with email + password (web). Disabled unless
   * EMAIL_SIGNUP_ENABLED (G4). Nobody becomes Admin through sign-up (G3):
   * staff are created by invite or the seed script.
   */
  async signUp(
    input: SignUpInput,
    ctx: SessionContext,
  ): Promise<{ member: Member; session: IssuedSession | null }> {
    if (!envConfig.EMAIL_SIGNUP_ENABLED)
      throw new DomainError("SIGNUP_DISABLED");
    const email = normalizeEmail(input.email);
    if (
      await this.db.member.findUnique({
        where: { email },
        select: { id: true },
      })
    ) {
      throw new DomainError("EMAIL_TAKEN");
    }

    const { firstName, lastName } = resolveNames(input);
    const username = await uniqueUsername(
      this.db,
      input.username,
      email.split("@")[0] ?? "user",
    );
    const passwordHash = await hashPassword(input.password);
    const verified = !envConfig.EMAIL_VERIFICATION_REQUIRED;

    const member = await runInTransaction(
      async (tx) => {
        const created = await tx.member.create({
          data: {
            email,
            username,
            firstName,
            lastName,
            passwordHash,
            passwordChangedAt: new Date(),
            role: "member",
            accountType: "COMPANY",
            onboardingStep: "COMPANY_PROFILE",
            emailVerifiedAt: verified ? new Date() : null,
          },
        });
        await this.provisioning.provision(tx, created.id, "COMPANY");
        return created;
      },
      { isolation: "Serializable" },
    );

    if (verified) return { member, session: await issueSession(member, ctx) };
    const sent = await this.sendVerification(member);
    if (!sent) Logger.warn("Verification email could not be sent at sign-up");
    return { member, session: null };
  }

  private async findByIdentifier(identifier: string): Promise<Member | null> {
    const normalized = identifier.trim().toLowerCase();
    return normalized.includes("@")
      ? this.db.member.findUnique({ where: { email: normalized } })
      : this.db.member.findUnique({ where: { username: normalized } });
  }

  async signIn(
    identifier: string,
    password: string,
    ctx: SessionContext,
  ): Promise<SignInResult> {
    const found = await this.findByIdentifier(identifier);
    // Known and unknown identifiers share one counter shape, so both lock (423) at the same point (S8).
    const subject = found?.id ?? `u_${identifierHash(identifier)}`;
    await this.reserveAttempt(subject, ctx, found);

    if (!found?.passwordHash || found.status === "DELETED") {
      await comparePassword(password, await getDummyHash());
      await this.events.log("sign_in.failed", {
        identifier,
        ctx,
        detail: { reason: "unknown" },
      });
      throw new DomainError("INVALID_CREDENTIALS");
    }

    const { valid, rehashNeeded } = await verifyAndRehash(
      password,
      found.passwordHash,
    );
    if (!valid) {
      await this.events.log("sign_in.failed", {
        member: found,
        ctx,
        detail: { reason: "password" },
      });
      throw new DomainError("INVALID_CREDENTIALS");
    }

    // Status is only revealed after the password proved correct.
    this.assertCanSignIn(found);
    if (envConfig.EMAIL_VERIFICATION_REQUIRED && !found.emailVerifiedAt) {
      throw new DomainError("EMAIL_NOT_VERIFIED");
    }

    await this.db.member.update({
      where: { id: found.id },
      data: {
        failedAttempts: 0,
        lockUntil: null,
        ...(rehashNeeded
          ? {
              passwordHash: await hashPassword(password),
              passwordChangedAt: new Date(),
            }
          : {}),
      },
    });
    await this.redis.cache
      .del(
        this.lockKey(found.id, ctx.ip),
        `${this.lockKey(found.id, ctx.ip)}:until`,
        this.accountFailKey(found.id),
      )
      .catch(() => undefined);

    // `found` carries the versions read before the password was checked: a reset
    // committing meanwhile makes issueSession refuse (S2).
    return this.completeSignIn(found, ctx, "password");
  }

  /**
   * The one place every first factor (password, phone, Google) ends (D4): a
   * member with 2FA gets a challenge, anyone else a session.
   */
  async completeSignIn(
    member: Member,
    ctx: SessionContext,
    via: FirstFactor,
  ): Promise<SignInResult> {
    this.assertCanSignIn(member);
    this.assertScopeMatchesMember(member, ctx);
    if (mfaMethodOf(member)) {
      const challenge = await this.mfa.createChallenge(member, ctx);
      return { kind: "mfa", ...challenge };
    }
    return this.openSession(member, ctx, via, {
      sessionVersion: member.sessionVersion,
      authVersion: member.authVersion,
    });
  }

  /** Issues the session for a member whose every required factor is proven. */
  async openSession(
    member: Member,
    ctx: SessionContext,
    via: FirstFactor | "mfa" | "invite",
    expected: { sessionVersion: number; authVersion: number },
  ): Promise<SignInResult & { kind: "session" }> {
    this.assertScopeMatchesMember(member, ctx);
    const session = await issueSession(member, ctx, { expected });
    // A completed sign-in counts as re-authentication for 10 minutes.
    await markReauthed(
      this.redis,
      session.family,
      expected.sessionVersion,
      expected.authVersion,
    );
    await this.events.log("sign_in.success", {
      member,
      ctx,
      detail: { via },
    });
    return { kind: "session", member, session };
  }

  /** BLOCKED and DELETED members cannot start sessions; SUSPENDED ones can (read-only). */
  assertCanSignIn(member: Pick<Member, "status" | "statusReason">): void {
    if (member.status === "BLOCKED")
      throw new DomainError("ACCOUNT_BLOCKED", { reason: member.statusReason });
    if (member.status === "DELETED")
      throw new DomainError("INVALID_CREDENTIALS");
  }

  private assertScopeMatchesMember(
    member: Pick<Member, "role">,
    ctx: SessionContext,
  ): void {
    if (ctx.sessionScope === "staff" && member.role === "member") {
      throw new DomainError("NOT_STAFF_ACCOUNT");
    }
    if (ctx.sessionScope === "member" && member.role !== "member") {
      throw new DomainError("STAFF_SIGN_IN_REQUIRED");
    }
  }

  private lockKey(subject: string, ip: string | undefined) {
    return this.redis.key("stafflock", subject, ip ?? "unknown");
  }

  private accountFailKey(subject: string) {
    return this.redis.key("signinfail", subject);
  }

  /**
   * Counts the attempt *before* the password is checked and refuses once the
   * limit is passed. Keyed on (account, IP) so an attacker cannot lock the owner
   * out (G19); a much higher per-account ceiling still caps distributed guessing.
   * With Redis down new password sign-ins are refused (S8).
   */
  private async reserveAttempt(
    subject: string,
    ctx: SessionContext,
    member: Member | null,
  ): Promise<void> {
    const ipKey = this.lockKey(subject, ctx.ip);
    const accountKey = this.accountFailKey(subject);
    let counts: [number, number];
    try {
      const [ipTtl, accountTtl, accountSoFar] = await Promise.all([
        this.redis.cache.pttl(`${ipKey}:until`),
        this.redis.cache.pttl(accountKey),
        this.redis.cache.get(accountKey),
      ]);
      const ceilingHit = Number(accountSoFar ?? 0) >= ACCOUNT_FAILURE_CEILING;
      const ttl = Math.max(ipTtl, ceilingHit ? accountTtl : -2);
      if (ttl > 0) throw this.lockedError(ttl);
      const reply = await this.redis.cache
        .multi()
        .incr(ipKey)
        .expire(ipKey, 3_600)
        .incr(accountKey)
        .expire(accountKey, ACCOUNT_FAILURE_WINDOW_SECONDS)
        .exec();
      counts = [Number(reply?.[0]?.[1] ?? 0), Number(reply?.[2]?.[1] ?? 0)];
    } catch (error) {
      if (error instanceof DomainError) {
        await this.events.log("sign_in.locked", {
          member,
          ctx,
        });
        throw error;
      }
      Logger.error("Sign-in counters unavailable; refusing sign-in", error);
      throw new DomainError("RATE_LIMITED");
    }
    // Progressive delay per (account, IP): 1 min, 2 min, 4 min … capped at 1 h.
    if (counts[0] > envConfig.MAX_SIGNIN_ATTEMPTS) {
      const seconds = Math.min(
        LOCK_BASE_SECONDS *
          2 ** (counts[0] - envConfig.MAX_SIGNIN_ATTEMPTS - 1),
        3_600,
      );
      await this.redis.cache
        .set(`${ipKey}:until`, "1", "EX", seconds)
        .catch(() => undefined);
      Logger.security("Sign-in locked after repeated attempts", { seconds });
      await this.events.log("sign_in.locked", { member, ctx });
      throw this.lockedError(seconds * 1000);
    }
  }

  private lockedError(ttlMs: number): DomainError {
    return new DomainError("ACCOUNT_LOCKED", {
      retryAfterSeconds: Math.ceil(ttlMs / 1000),
    });
  }

  /**
   * Rotates the refresh token. Presenting a token that was already rotated
   * (outside the grace window) means it was stolen or replayed, so the whole
   * family is revoked.
   */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: refresh rotation and reuse detection stay in one reviewed function (auth layer rule 1)
  async refresh(
    ctx: SessionContext,
  ): Promise<{ member: Member; session: IssuedSession }> {
    const fail = (code: ErrorCode, target?: CookieTarget): never => {
      clearRefreshCookie(ctx, target);
      throw new DomainError(code);
    };

    const raw = getRefreshTokenFromContext(ctx);
    if (!raw) return fail("REFRESH_MISSING");

    const stored = await this.db.refreshToken.findUnique({
      where: { tokenHash: hashToken(raw) },
      include: { member: true },
    });
    if (!stored) return fail("REFRESH_INVALID");

    const { member } = stored;
    const cookieTarget: CookieTarget | undefined =
      stored.clientKind === "ADMIN"
        ? "ADMIN"
        : stored.clientKind === "WEB"
          ? "WEB"
          : undefined;
    const now = new Date();
    const usable = member.status !== "BLOCKED" && member.status !== "DELETED";

    if (stored.revokedAt) {
      const rotatedJustNow =
        stored.replacedBy !== null &&
        now.getTime() - stored.revokedAt.getTime() <= ROTATION_GRACE_MS;
      if (rotatedJustNow && usable)
        return this.graceRefresh(stored, member, ctx);
      await this.revokeFamily(member.id, stored.family);
      Logger.security("Refresh token reuse detected; session family revoked", {
        memberId: member.id,
      });
      await this.events.log("session.token_reuse", { member, ctx });
      return fail("REFRESH_REUSED", cookieTarget);
    }

    if (stored.expiresAt <= now || !usable) {
      await this.revokeFamily(member.id, stored.family);
      return fail("REFRESH_EXPIRED", cookieTarget);
    }

    if (stored.clientKind === "ADMIN") {
      const lastUsed = (stored.lastUsedAt ?? stored.createdAt).getTime();
      if (
        now.getTime() - lastUsed >
        envConfig.STAFF_IDLE_TIMEOUT_SECONDS * 1000
      ) {
        await this.revokeFamily(member.id, stored.family);
        return fail("STAFF_IDLE_TIMEOUT", cookieTarget);
      }
    }

    // The claim and the insert share one transaction with a lock on the member
    // row, so a password reset cannot commit between them (S1).
    const session = await issueSession(
      member,
      { ...ctx, deviceId: ctx.deviceId ?? stored.deviceId ?? undefined },
      {
        family: stored.family,
        expiresAt: stored.expiresAt,
        replaces: stored.id,
      },
    ).catch((error: unknown) => {
      if (error instanceof DomainError && error.code === "REFRESH_INVALID")
        return fail("REFRESH_INVALID", cookieTarget);
      throw error;
    });
    return { member, session };
  }

  /**
   * Duplicate in-flight refresh. Web: the browser already holds the successor
   * cookie, so only a new access token is returned. Mobile: the client lost the
   * response, so the unused successor is replaced by a fresh token.
   */
  private async graceRefresh(
    stored: {
      id: string;
      family: string;
      expiresAt: Date;
      replacedBy: string | null;
      deviceId: string | null;
    },
    member: Member,
    ctx: SessionContext,
  ): Promise<{ member: Member; session: IssuedSession }> {
    if (ctx.clientKind !== "MOBILE") {
      return {
        member,
        session: {
          ...mintAccessToken(member, stored.family),
          family: stored.family,
          refreshExpiresAt: stored.expiresAt,
        },
      };
    }
    const successorId = stored.replacedBy;
    const fail = async (): Promise<never> => {
      await this.revokeFamily(member.id, stored.family);
      clearRefreshCookie(ctx);
      throw new DomainError("REFRESH_REUSED");
    };
    if (!successorId) return fail();
    const session = await issueSession(
      member,
      { ...ctx, deviceId: ctx.deviceId ?? stored.deviceId ?? undefined },
      {
        family: stored.family,
        expiresAt: stored.expiresAt,
        replaces: successorId,
      },
    ).catch((error: unknown) => {
      if (error instanceof DomainError && error.code === "REFRESH_INVALID")
        return fail();
      throw error;
    });
    return { member, session };
  }

  private async revokeFamily(memberId: string, family: string): Promise<void> {
    await this.db.refreshToken.updateMany({
      where: { family, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.sessions.revokeFamily(memberId, family);
  }

  /** Revokes the current session family and clears the cookie. Always succeeds. */
  async signOut(ctx: SessionContext): Promise<void> {
    const raw = getRefreshTokenFromContext(ctx);
    let target: CookieTarget | undefined;
    if (raw) {
      const stored = await this.db.refreshToken.findUnique({
        where: { tokenHash: hashToken(raw) },
        select: { family: true, memberId: true, clientKind: true },
      });
      if (stored) {
        target = stored.clientKind === "ADMIN" ? "ADMIN" : "WEB";
        await this.revokeFamily(stored.memberId, stored.family);
        await this.events.log("sign_out", {
          member: { id: stored.memberId, role: "member" },
          ctx,
        });
      }
    }
    clearRefreshCookie(ctx, target);
  }

  /** Signs the member out of every device (also invalidates live access tokens). */
  async signOutEverywhere(
    memberId: string,
    ctx?: SessionContext,
  ): Promise<void> {
    // Member row first, then sessions (lock order, T9).
    const [member] = await this.db.$transaction([
      this.db.member.update({
        where: { id: memberId },
        data: { sessionVersion: { increment: 1 } },
        select: { role: true },
      }),
      this.db.refreshToken.updateMany({
        where: { memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.sessions.revokeMember(memberId);
    await this.events.log("sign_out.all", {
      member: { id: memberId, role: member.role },
      ctx,
    });
    if (ctx) {
      clearRefreshCookie(ctx, member.role === "member" ? "WEB" : "ADMIN");
    }
  }

  async verifyEmail(token: string): Promise<void> {
    const record = await this.db.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new DomainError("INVALID_TOKEN");
    }
    await this.db.$transaction(async (tx) => {
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TOKEN");
      await tx.member.update({
        where: { id: record.memberId },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  /** Always resolves; never reveals whether the address is registered. */
  async resendVerification(email: string): Promise<void> {
    const member = await this.db.member.findUnique({
      where: { email: normalizeEmail(email) },
    });
    if (member && member.status === "ACTIVE" && !member.emailVerifiedAt)
      await this.sendVerification(member);
  }

  /**
   * Always resolves with the same answer and the same work for every address:
   * nothing here looks the account up or calls a provider (S7). The worker does
   * the rest (`processResetRequest`).
   */
  async requestPasswordReset(email: string): Promise<void> {
    await this.queues.add("auth.reset_request", {
      emailEnc: encryptField(normalizeEmail(email)),
    });
  }

  /** Worker job `auth.reset_request`: per-address limit, then token and email for real accounts. */
  async processResetRequest(emailEnc: string): Promise<void> {
    const email = decryptField(emailEnc);
    const limit = await this.limiter.consume(
      "passwordResetEmail",
      hmac(email, "reset-email"),
    );
    // Over the limit: dropped silently, so a flood cannot mail an address.
    if (!limit.allowed) return;
    const member = await this.db.member.findUnique({ where: { email } });
    if (
      !member?.email ||
      !member.passwordHash ||
      member.status === "BLOCKED" ||
      member.status === "DELETED"
    )
      return;
    await this.sendResetLink(member);
  }

  /** Creates the one live reset token of `member` and queues the link. Also used after an admin 2FA reset. */
  async sendResetLink(
    member: Pick<Member, "id" | "email" | "role" | "locale"> & {
      email: string | null;
    },
  ): Promise<void> {
    if (!member.email) return;
    const rawToken = createOpaqueToken();
    await runInTransaction(async (tx) => {
      // Member row first (T9): two requests at once leave exactly one live token (S10).
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${member.id}::uuid FOR UPDATE`;
      await tx.passwordResetToken.deleteMany({
        where: { memberId: member.id, usedAt: null },
      });
      await tx.passwordResetToken.create({
        data: {
          memberId: member.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
        },
      });
      await this.events.record(tx, "password.reset_requested", {
        member: { id: member.id, role: member.role },
      });
    });
    // The link keeps the token in the fragment: it never reaches server logs or Referer.
    const origin =
      member.role === "member"
        ? frontendUrl()
        : (envConfig.ADMIN_URL ?? frontendUrl());
    await this.queues.add(
      "auth.email",
      templateEmail(
        "password_reset",
        member.email,
        {},
        {
          locale: member.locale,
          secrets: {
            link: `${origin.replace(/\/$/, "")}/auth/reset-password#token=${encodeURIComponent(rawToken)}`,
          },
          notAfter: Date.now() + PASSWORD_RESET_TTL_MS,
        },
      ),
    );
  }

  /**
   * Sets a new password, then signs the member out of every device. An account
   * with 2FA also needs a TOTP or recovery code (D3); without it the token is
   * *not* consumed.
   */
  async resetPassword(
    token: string,
    newPassword: string,
    factor: { code?: string; recoveryCode?: string },
    ctx: AuthEventContext,
  ): Promise<{ surface: "STAFF" | "MEMBER" }> {
    const invalid = () => new DomainError("INVALID_TOKEN");
    const record = await this.db.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { member: true },
    });
    if (
      !record ||
      record.usedAt ||
      record.expiresAt <= new Date() ||
      record.member.status === "BLOCKED" ||
      record.member.status === "DELETED"
    ) {
      await this.events.log("password.reset_failed", {
        member: record?.member,
        ctx,
        detail: { reason: "token" },
      });
      throw invalid();
    }
    const { member } = record;

    let recovery: Awaited<ReturnType<MfaService["checkResetFactor"]>> | null =
      null;
    if (mfaMethodOf(member)) {
      if (!factor.code && !factor.recoveryCode)
        throw new DomainError("RESET_SECOND_FACTOR_REQUIRED");
      recovery = await this.mfa.checkResetFactor(member, factor, ctx);
    }

    // Argon2 is slow: hash before the transaction opens.
    const passwordHash = await hashPassword(newPassword);
    await runInTransaction(async (tx) => {
      // Member row first (T9), so a refresh or sign-in in flight sees the new state.
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${member.id}::uuid FOR UPDATE`;
      const current = await tx.member.findUniqueOrThrow({
        where: { id: member.id },
        select: { status: true, emailVerifiedAt: true },
      });
      if (current.status === "BLOCKED" || current.status === "DELETED")
        throw invalid();
      // Claim the token first so a replayed link cannot succeed twice.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw invalid();
      if (recovery?.kind === "recovery") {
        const used = await this.mfa.consumeRecoveryMatch(
          tx,
          member.id,
          recovery.match,
        );
        if (!used) throw new DomainError("MFA_CODE_INVALID");
      }
      await tx.passwordResetToken.updateMany({
        where: { memberId: member.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.member.update({
        where: { id: member.id },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          failedAttempts: 0,
          lockUntil: null,
          sessionVersion: { increment: 1 },
          authVersion: { increment: 1 },
          // Receiving the reset email proves control of the address.
          ...(current.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
        },
      });
      await tx.refreshToken.updateMany({
        where: { memberId: member.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.events.record(tx, "password.reset", { member, ctx });
    });
    await this.sessions.revokeMember(member.id);
    await this.sendNotice(member, "password_changed");
    return { surface: member.role === "member" ? "MEMBER" : "STAFF" };
  }

  /** Short "was this you?" email after a security change. Best effort. */
  async sendNotice(
    member: Pick<Member, "email" | "locale">,
    kind: "password_changed" | "mfa_changed",
  ): Promise<void> {
    if (!member.email) return;
    await this.queues
      .add(
        "auth.email",
        templateEmail(
          "security_alert",
          member.email,
          { variant: kind, occurredAt: new Date().toISOString() },
          { locale: member.locale },
        ),
      )
      .catch((error: unknown) => Logger.error("Notice not queued", error));
  }

  /** Changes the signed-in member's password; every session (including this one) ends. */
  async changePassword(
    memberId: string,
    currentPassword: string,
    newPassword: string,
    ctx?: AuthEventContext,
  ): Promise<void> {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
    });
    if (
      !member?.passwordHash ||
      !(await comparePassword(currentPassword, member.passwordHash))
    ) {
      throw new DomainError("INVALID_CURRENT_PASSWORD");
    }
    const passwordHash = await hashPassword(newPassword);
    await runInTransaction(async (tx) => {
      await tx.member.update({
        where: { id: memberId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          sessionVersion: { increment: 1 },
          authVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      // A reset link requested earlier must not outlive the change (S10).
      await tx.passwordResetToken.deleteMany({
        where: { memberId, usedAt: null },
      });
      await this.events.record(tx, "password.changed", { member, ctx });
    });
    await this.sessions.revokeMember(memberId);
    await this.sendNotice(member, "password_changed");
  }

  /** Deletes expired/used tokens (worker schedule `auth.purge`). */
  async purgeExpiredTokens(): Promise<void> {
    await this.events.purge();
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    await this.db.$transaction([
      this.db.refreshToken.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: dayAgo } }, { revokedAt: { lt: dayAgo } }],
        },
      }),
      this.db.passwordResetToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
      }),
      this.db.emailVerificationToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
      }),
      this.db.adminInvite.deleteMany({
        where: { expiresAt: { lt: new Date(now.getTime() - 30 * 86_400_000) } },
      }),
    ]);
  }

  /** Reload cached session state after a profile/MFA/role change. */
  async refreshSnapshot(memberId: string): Promise<void> {
    await this.sessions.refreshMember(memberId);
  }

  /** Signed-in devices (one row per live refresh family). */
  async listSessions(memberId: string, currentFamily: string) {
    const rows = await this.db.refreshToken.findMany({
      where: { memberId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: {
        family: true,
        clientKind: true,
        deviceId: true,
        appVersion: true,
        userAgent: true,
        ipAddress: true,
        createdAt: true,
        lastUsedAt: true,
        expiresAt: true,
      },
    });
    const starts = await this.db.refreshToken.groupBy({
      by: ["family"],
      where: { family: { in: rows.map((row) => row.family) } },
      _min: { createdAt: true },
    });
    const startedAt = new Map(starts.map((s) => [s.family, s._min.createdAt]));
    return rows.map((row) => ({
      family: row.family,
      clientKind: row.clientKind,
      deviceId: row.deviceId,
      appVersion: row.appVersion,
      userAgent: row.userAgent,
      ip: row.ipAddress,
      signedInAt: startedAt.get(row.family) ?? row.createdAt,
      lastUsedAt: row.lastUsedAt ?? row.createdAt,
      expiresAt: row.expiresAt,
      current: row.family === currentFamily,
    }));
  }

  /** Signs one device out. Unknown or foreign families are a 404 (BOLA-safe). */
  async revokeSession(memberId: string, family: string): Promise<void> {
    const owned = await this.db.refreshToken.findFirst({
      where: { memberId, family },
      select: { id: true },
    });
    if (!owned) throw new DomainError("NOT_FOUND");
    await this.revokeFamily(memberId, family);
  }

  async memberById(memberId: string): Promise<Member> {
    const member = await this.db.member.findUnique({ where: { id: memberId } });
    if (!member) throw new DomainError("SESSION_INVALID");
    return member;
  }
}
