/**
 * Google sign-in for talent and companies. The ID token is verified first, the
 * member is found by Google's stable subject, then by a verified email. The
 * token is consumed only once every precondition holds, so "choose an account
 * type" can be answered with the same token.
 */
import crypto from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { type AccountType, type Member, Prisma } from "@prisma/client";
import {
  GOOGLE_VERIFIER,
  type GoogleProfile,
  type GoogleVerifier,
} from "../../../core/adapters/adapters";
import { FeatureFlagsService } from "../../../core/config/feature-flags.service";
import { DomainError } from "../../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../../core/prisma/prisma.service";
import { RedisService } from "../../../core/redis/redis.service";
import type { SessionContext } from "../../../shared/utils/auth-session.util";
import { ConsentsService } from "../../accounts/consents.service";
import {
  ProvisioningService,
  splitFullName,
} from "../../accounts/provisioning.service";
import { AuthService, type SignInResult } from "../auth.service";
import type { GoogleSignInDto } from "../dto/auth.dto";
import { AuthEventsService } from "../events/auth-events.service";

const CONSUMED_TTL_SECONDS = 600;

@Injectable()
export class GoogleAuthService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly flags: FeatureFlagsService,
    private readonly provisioning: ProvisioningService,
    private readonly consents: ConsentsService,
    private readonly auth: AuthService,
    private readonly events: AuthEventsService,
    @Inject(GOOGLE_VERIFIER) private readonly google: GoogleVerifier,
  ) {}

  get webClientId(): string | null {
    return this.google.webClientId;
  }

  private async verifyToken(idToken: string): Promise<GoogleProfile> {
    const profile = await this.google.verify(idToken);
    if (!profile) throw new DomainError("GOOGLE_TOKEN_INVALID");
    return profile;
  }

  private async consume(idToken: string): Promise<void> {
    const hash = crypto.createHash("sha256").update(idToken).digest("hex");
    const first = await this.redis.cache.set(
      this.redis.key("google-token", hash),
      "1",
      "EX",
      CONSUMED_TTL_SECONDS,
      "NX",
    );
    if (first !== "OK") throw new DomainError("GOOGLE_TOKEN_INVALID");
  }

  /** The member this Google account signs in, or null for a new member. */
  private async find(
    db: Tx | PrismaService,
    profile: GoogleProfile,
  ): Promise<Member | null> {
    const identity = await db.memberIdentity.findUnique({
      where: {
        provider_subject: { provider: "GOOGLE", subject: profile.subject },
      },
      include: { member: true },
    });
    const member =
      identity?.member ??
      (await db.member.findUnique({ where: { email: profile.email } }));
    if (!member) return null;
    if (member.role !== "member")
      throw new DomainError(
        "FORBIDDEN",
        undefined,
        "Staff accounts sign in with email and password",
      );
    if (!identity) {
      const other = await db.memberIdentity.count({
        where: { memberId: member.id, provider: "GOOGLE" },
      });
      // Linking an unverified email would hand over an account its owner never proved.
      if (!member.emailVerifiedAt || other > 0)
        throw new DomainError("GOOGLE_EMAIL_CONFLICT");
    }
    return member;
  }

  private assertCanJoin(
    member: Member | null,
    input: GoogleSignInDto,
  ): asserts input is GoogleSignInDto & { accountType: AccountType } {
    if (member) {
      if (input.accountType && member.accountType !== input.accountType)
        throw new DomainError("ACCOUNT_TYPE_MISMATCH");
      return;
    }
    if (!input.accountType)
      throw new DomainError("NEW_MEMBER_ACCOUNT_TYPE_REQUIRED");
    if (!input.consents) throw new DomainError("CONSENT_REQUIRED");
  }

  private async findOrCreate(
    tx: Tx,
    profile: GoogleProfile,
    input: GoogleSignInDto,
    ctx: SessionContext,
  ): Promise<{ member: Member; isNewMember: boolean }> {
    const existing = await this.find(tx, profile);
    this.assertCanJoin(existing, input);
    const member =
      existing ??
      (await this.create(tx, profile, input.accountType, input, ctx));
    const used = { email: profile.email, lastUsedAt: new Date() };
    await tx.memberIdentity.upsert({
      where: {
        provider_subject: { provider: "GOOGLE", subject: profile.subject },
      },
      create: {
        memberId: member.id,
        provider: "GOOGLE",
        subject: profile.subject,
        ...used,
      },
      update: used,
    });
    return { member, isNewMember: !existing };
  }

  private async create(
    tx: Tx,
    profile: GoogleProfile,
    accountType: AccountType,
    input: GoogleSignInDto,
    ctx: SessionContext,
  ): Promise<Member> {
    const parsedName = splitFullName(input.name);
    const firstName = parsedName.firstName || profile.firstName;
    const lastName = parsedName.firstName
      ? parsedName.lastName
      : profile.lastName;
    const fullName =
      input.name?.trim() ||
      [firstName, lastName].filter(Boolean).join(" ").trim();
    const member = await tx.member.create({
      data: {
        username: `tc_${crypto.randomBytes(6).toString("hex")}`,
        email: profile.email,
        emailVerifiedAt: new Date(),
        firstName,
        lastName,
        role: "member",
        accountType,
        onboardingStep:
          accountType === "TALENT" ? "BASIC_DETAILS" : "COMPANY_PROFILE",
      },
    });
    await this.provisioning.provision(tx, member.id, accountType, {
      name: fullName || undefined,
      workEmail:
        accountType === "COMPANY"
          ? (input.workEmail ?? profile.email)
          : undefined,
    });
    if (input.consents)
      await this.consents.recordSignupConsents(
        tx,
        member.id,
        input.consents,
        ctx,
      );
    return member;
  }

  async signIn(input: GoogleSignInDto, ctx: SessionContext) {
    if (!(await this.flags.isEnabled("googleLogin")))
      throw new DomainError("GOOGLE_LOGIN_DISABLED");
    const profile = await this.verifyToken(input.idToken);
    this.assertCanJoin(await this.find(this.db, profile), input);
    await this.consume(input.idToken);

    const attempt = () =>
      runInTransaction((tx) => this.findOrCreate(tx, profile, input, ctx), {
        isolation: "Serializable",
      });
    const { member, isNewMember } = await attempt().catch((error) => {
      // A parallel first sign-in created the member; find it instead.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        return attempt();
      throw error;
    });
    // 2FA applies after Google sign-in too (D4).
    const result: SignInResult = await this.auth.completeSignIn(
      member,
      { ...ctx, deviceId: input.deviceId },
      "google",
    );
    if (isNewMember)
      await this.events.log("account.created", {
        member,
        ctx,
        detail: { via: "google" },
      });
    return { result, member, isNewMember };
  }

  /** Re-confirmation (account deletion): the token must belong to this member. */
  async confirm(memberId: string, idToken: string): Promise<void> {
    const profile = await this.verifyToken(idToken);
    const own = await this.db.memberIdentity.count({
      where: { memberId, provider: "GOOGLE", subject: profile.subject },
    });
    if (own === 0) throw new DomainError("GOOGLE_TOKEN_INVALID");
    await this.consume(idToken);
  }
}
