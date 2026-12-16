/**
 * Company profiles, work-email verification (6-digit code via Resend, HMAC
 * in Redis, 10 min, 5 attempts) and onboarding. The only module that writes
 * company_profiles.
 */

import { Injectable } from "@nestjs/common";
import {
  type CompanyProfile,
  type CompanyVerificationStatus,
  Prisma,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { CacheService } from "../../core/cache/cache.service";
import { hmac, randomNumericCode, safeEqualHex } from "../../core/crypto/hmac";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { QueueService } from "../../core/queue/queue.service";
import { RedisService } from "../../core/redis/redis.service";
import { maskOptional } from "../../core/text/contact-masker";
import { nextHandleChange } from "../../core/text/handle";
import { templateEmail } from "../../shared/emails/job";
import type { ProvisionSeed } from "../accounts/provisioning.service";
import { EntitlementsService } from "../billing/entitlements.service";
import { CatalogService } from "../catalog/catalog.service";
import { CreditsService } from "../credits/credits.service";
import { HandlesService } from "../handles/handles.service";
import { MediaService } from "../media/media.service";
import { MemberStateService } from "../members/member-state.service";
import type { OnboardingStatus } from "../talent/talent.onboarding";
import { computeCompanyOnboarding, isFreemail } from "./company.onboarding";
import { CompanyDirectoryService } from "./company-directory.service";
import type { UpdateCompanyDto } from "./dto/company.dto";

const SUMMARY_TTL_SECONDS = 300;
const summaryKey = (companyId: string) => `company:summary:v3:${companyId}`;
const companyTag = (companyId: string) => `company:${companyId}`;

export interface CompanySummary {
  id: string;
  handle: string;
  name: string;
  verified: boolean;
  categoryCode: string | null;
  cityId: number | null;
  logoUrl: string | null;
  /** Plan perk: "Verified Client". */
  clientBadge: boolean;
}

const CODE_TTL_SECONDS = 600;
const MAX_CODE_ATTEMPTS = 5;

@Injectable()
export class CompanyService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly catalog: CatalogService,
    private readonly credits: CreditsService,
    private readonly media: MediaService,
    private readonly members: MemberStateService,
    private readonly queues: QueueService,
    private readonly cache: CacheService,
    private readonly entitlements: EntitlementsService,
    private readonly directory: CompanyDirectoryService,
    private readonly handles: HandlesService,
  ) {}

  /** The company name is unknown at sign-up, so the first handle comes from the owner's name. */
  async createProfile(
    tx: Tx,
    memberId: string,
    seed?: ProvisionSeed,
  ): Promise<string> {
    const member = await tx.member.findUniqueOrThrow({
      where: { id: memberId },
      select: { firstName: true, lastName: true },
    });
    const fullName =
      seed?.name?.trim() ||
      [member.firstName, member.lastName].filter(Boolean).join(" ").trim();
    const workEmail = seed?.workEmail?.trim().toLowerCase() || null;
    const handle = await this.handles.reserveInitial(
      tx,
      fullName || `${member.firstName} ${member.lastName}`,
      "company",
    );
    const profile = await tx.companyProfile.create({
      data: {
        memberId,
        handle,
        ...(fullName ? { representativeName: fullName } : {}),
        ...(workEmail
          ? { workEmail, workEmailIsFreemail: isFreemail(workEmail) }
          : {}),
        members: { create: { memberId, role: "OWNER" } },
      },
    });
    await this.handles.attach(tx, handle, { companyId: profile.id });
    await this.credits.createWallet(tx, profile.id);
    return profile.id;
  }

  /** Owner-only handle change (30-day limit); the old handle keeps redirecting. */
  async updateHandle(user: AuthUser, handle: string) {
    const companyId = this.companyIdOf(user);
    await this.handles.claim({ companyId }, handle);
    await this.invalidateSummary(companyId);
    return this.getMe(user);
  }

  private companyIdOf(user: AuthUser): string {
    if (!user.companyId) throw new DomainError("PROFILE_NOT_FOUND");
    return user.companyId;
  }

  private async load(
    companyId: string,
    client: Tx | PrismaService = this.db,
  ): Promise<CompanyProfile> {
    const company = await client.companyProfile.findUnique({
      where: { id: companyId },
    });
    if (!company) throw new DomainError("PROFILE_NOT_FOUND");
    return company;
  }

  onboardingOf(company: CompanyProfile): OnboardingStatus {
    return computeCompanyOnboarding({
      companyName: company.companyName,
      representativeName: company.representativeName,
      designation: company.designation,
      categoryCode: company.categoryCode,
      cityId: company.cityId,
      workEmail: company.workEmail,
      workEmailVerified: company.workEmailVerifiedAt !== null,
      verificationStatus: company.verificationStatus,
    });
  }

  async onboardingStatus(companyId: string): Promise<OnboardingStatus> {
    return this.onboardingOf(await this.load(companyId));
  }

  private async syncOnboarding(
    company: CompanyProfile,
    tx?: Tx,
  ): Promise<void> {
    await this.members.setOnboardingStep(
      company.memberId,
      this.onboardingOf(company).step,
      tx,
    );
  }

  async dto(company: CompanyProfile) {
    const logo = company.logoMediaId
      ? (await this.media.viewsByIds([company.logoMediaId])).get(
          company.logoMediaId,
        )
      : null;
    return {
      id: company.id,
      handle: company.handle,
      /** Null when the handle can be changed now. */
      nextHandleChangeAt: nextHandleChange(company.handleChangedAt),
      companyName: company.companyName,
      representativeName: company.representativeName,
      designation: company.designation,
      workEmail: company.workEmail,
      workEmailVerified: company.workEmailVerifiedAt !== null,
      workEmailIsFreemail: company.workEmailIsFreemail,
      categoryCode: company.categoryCode,
      cityId: company.cityId,
      website: company.website,
      logo: logo ?? null,
      about: company.about,
      hiringTypes: company.hiringTypes,
      hiringCityIds: company.hiringCityIds,
      budgetRange: company.budgetRange,
      languageCodes: company.languageCodes,
      verifiedFirst: company.verifiedFirst,
      gstin: company.gstin,
      billingStateCode: company.billingStateCode,
      billingAddress: company.billingAddress,
      verificationStatus: company.verificationStatus,
      verified: company.verificationStatus === "VERIFIED",
      verifiedAt: company.verifiedAt,
      version: company.version,
      onboarding: this.onboardingOf(company),
    };
  }

  async getMe(user: AuthUser) {
    return this.dto(await this.load(this.companyIdOf(user)));
  }

  private async backfillOwnerNames(
    tx: Tx,
    memberId: string,
    representativeName: string,
  ): Promise<void> {
    const member = await tx.member.findUnique({
      where: { id: memberId },
      select: { firstName: true, lastName: true },
    });
    if (!member || member.firstName.trim()) return;
    const parts = representativeName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return;
    await tx.member.update({
      where: { id: memberId },
      data: {
        firstName: parts[0],
        ...(member.lastName.trim()
          ? {}
          : { lastName: parts.slice(1).join(" ") }),
      },
    });
  }

  async updateMe(user: AuthUser, input: UpdateCompanyDto) {
    const companyId = this.companyIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes(
      "categoryCode",
      [input.categoryCode],
      codes.companyCategories,
    );
    this.catalog.assertCodes("cityId", [input.cityId], codes.cities);
    if (input.hiringCityIds)
      this.catalog.assertCodes(
        "hiringCityIds",
        input.hiringCityIds,
        codes.cities,
      );
    if (input.languageCodes)
      this.catalog.assertCodes(
        "languageCodes",
        input.languageCodes,
        codes.languages,
      );
    const stateCode = Number(input.billingStateCode);
    if (input.billingStateCode && (stateCode < 1 || stateCode > 38)) {
      throw new DomainError("VALIDATION_ERROR", {
        billingStateCode: "Unknown GST state code",
      });
    }
    if (input.logoMediaId)
      await this.media.assertUsable(
        await this.directory.activeMemberIds(companyId),
        [input.logoMediaId],
        ["LOGO"],
      );

    const company = await runInTransaction(async (tx) => {
      const current = await this.load(companyId, tx);
      const emailChanged =
        current.workEmail?.toLowerCase() !== input.workEmail.toLowerCase();
      const updated = await tx.companyProfile.update({
        where: { id: companyId },
        data: {
          companyName: input.companyName,
          representativeName: input.representativeName,
          designation: input.designation ?? null,
          workEmail: input.workEmail,
          ...(emailChanged
            ? {
                workEmailVerifiedAt: null,
                workEmailIsFreemail: isFreemail(input.workEmail),
              }
            : {}),
          categoryCode: input.categoryCode,
          cityId: input.cityId,
          website: input.website ?? null,
          logoMediaId: input.logoMediaId ?? null,
          about: maskOptional(input.about) ?? null,
          ...(input.hiringTypes && { hiringTypes: input.hiringTypes }),
          ...(input.hiringCityIds && { hiringCityIds: input.hiringCityIds }),
          ...(input.budgetRange !== undefined && {
            budgetRange: input.budgetRange,
          }),
          ...(input.languageCodes && { languageCodes: input.languageCodes }),
          ...(input.verifiedFirst !== undefined && {
            verifiedFirst: input.verifiedFirst,
          }),
          billingStateCode:
            input.billingStateCode ?? codes.cities.get(input.cityId) ?? null,
          billingAddress: (input.billingAddress ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          version: { increment: 1 },
        },
      });
      await this.syncOnboarding(updated, tx);
      await this.backfillOwnerNames(tx, user.id, input.representativeName);
      return updated;
    });
    await this.invalidateSummary(companyId);
    return this.dto(company);
  }

  private codeKey(companyId: string) {
    return this.redis.key("workemail", companyId);
  }

  async sendWorkEmailCode(
    user: AuthUser,
  ): Promise<{ expiresIn: number; isFreemail: boolean }> {
    const company = await this.load(this.companyIdOf(user));
    if (!company.workEmail) throw new DomainError("WORK_EMAIL_NOT_SET");
    if (company.workEmailVerifiedAt) throw new DomainError("ALREADY_VERIFIED");
    const code = randomNumericCode();
    await this.redis.cache.hset(this.codeKey(company.id), {
      h: hmac(`${company.workEmail.toLowerCase()}|${code}`, "work-email"),
      a: "0",
    });
    await this.redis.cache.expire(this.codeKey(company.id), CODE_TTL_SECONDS);
    await this.queues.add(
      "email.send",
      templateEmail(
        "otp",
        company.workEmail,
        {
          purpose: "work_email_code",
          minutes: Math.round(CODE_TTL_SECONDS / 60),
        },
        {
          locale: user.locale,
          secrets: { code },
          notAfter: Date.now() + CODE_TTL_SECONDS * 1000,
        },
      ),
    );
    return {
      expiresIn: CODE_TTL_SECONDS,
      isFreemail: company.workEmailIsFreemail,
    };
  }

  async verifyWorkEmail(user: AuthUser, code: string) {
    const company = await this.load(this.companyIdOf(user));
    if (!company.workEmail) throw new DomainError("WORK_EMAIL_NOT_SET");
    const key = this.codeKey(company.id);
    const stored = await this.redis.cache.hget(key, "h");
    if (!stored) throw new DomainError("WORK_EMAIL_CODE_INVALID");
    const attempts = await this.redis.cache.hincrby(key, "a", 1);
    if (attempts > MAX_CODE_ATTEMPTS) {
      await this.redis.cache.del(key);
      throw new DomainError("WORK_EMAIL_CODE_INVALID");
    }
    if (
      !safeEqualHex(
        stored,
        hmac(`${company.workEmail.toLowerCase()}|${code}`, "work-email"),
      )
    ) {
      throw new DomainError("WORK_EMAIL_CODE_INVALID");
    }
    if ((await this.redis.cache.del(key)) !== 1)
      throw new DomainError("WORK_EMAIL_CODE_INVALID");
    const updated = await runInTransaction(async (tx) => {
      const row = await tx.companyProfile.update({
        where: { id: company.id },
        data: { workEmailVerifiedAt: new Date(), version: { increment: 1 } },
      });
      await this.syncOnboarding(row, tx);
      return row;
    });
    return this.dto(updated);
  }

  // ------------------------------------------------------------------ internal API

  async byId(companyId: string, tx?: Tx): Promise<CompanyProfile | null> {
    return (tx ?? this.db).companyProfile.findUnique({
      where: { id: companyId },
    });
  }

  async setVerification(
    tx: Tx,
    companyId: string,
    data: {
      status: CompanyVerificationStatus;
      gstin?: string;
      signupGranted?: boolean;
    },
  ): Promise<CompanyProfile> {
    const updated = await tx.companyProfile.update({
      where: { id: companyId },
      data: {
        verificationStatus: data.status,
        ...(data.gstin ? { gstin: data.gstin } : {}),
        ...(data.status === "VERIFIED" ? { verifiedAt: new Date() } : {}),
        ...(data.signupGranted ? { signupCreditsGrantedAt: new Date() } : {}),
        version: { increment: 1 },
      },
    });
    await this.syncOnboarding(updated, tx);
    // The caller's transaction is still open; entries re-read before commit
    // expire with the 5 min TTL at the latest.
    await this.invalidateSummary(companyId);
    return updated;
  }

  /** Logged-out `/c/<handle>` page: identity only, never billing, GSTIN or work email. */
  async publicView(companyId: string) {
    const [company, summary] = await Promise.all([
      this.load(companyId),
      this.summary(companyId),
    ]);
    return {
      handle: company.handle,
      name: summary.name,
      logoUrl: summary.logoUrl,
      verified: summary.verified,
      clientBadge: summary.clientBadge,
      categoryCode: company.categoryCode,
      cityId: company.cityId,
      website: company.website,
      about: company.about,
    };
  }

  /** Name and badge shown on listings, chats and notifications (cached 5 min). */
  async summary(companyId: string) {
    const summary = (await this.summaries([companyId])).get(companyId);
    if (!summary) throw new DomainError("PROFILE_NOT_FOUND");
    return summary;
  }

  /** Batched `summary`: one MGET, then one company query and one media query for the misses. */
  async summaries(companyIds: string[]): Promise<Map<string, CompanySummary>> {
    const ids = [...new Set(companyIds)];
    const cached = await this.cache.getMany<CompanySummary>(
      ids.map(summaryKey),
    );
    const result = new Map<string, CompanySummary>();
    const misses: string[] = [];
    ids.forEach((id, index) => {
      const hit = cached[index];
      if (hit) result.set(id, hit);
      else misses.push(id);
    });
    if (misses.length === 0) return result;
    const rows = await this.db.companyProfile.findMany({
      where: { id: { in: misses } },
      select: {
        id: true,
        handle: true,
        companyName: true,
        verificationStatus: true,
        categoryCode: true,
        cityId: true,
        logoMediaId: true,
      },
    });
    const logos = await this.media.viewsByIds(
      rows.flatMap((row) => (row.logoMediaId ? [row.logoMediaId] : [])),
    );
    const badges = await this.entitlements.badgeCompanies(misses);
    const fresh = rows.map((row) => {
      const logo = row.logoMediaId ? logos.get(row.logoMediaId) : undefined;
      const summary: CompanySummary = {
        id: row.id,
        handle: row.handle,
        name: row.companyName,
        verified: row.verificationStatus === "VERIFIED",
        categoryCode: row.categoryCode,
        cityId: row.cityId,
        logoUrl: logo?.variants.w320 ?? logo?.url ?? null,
        clientBadge:
          badges.has(row.id) && row.verificationStatus === "VERIFIED",
      };
      result.set(row.id, summary);
      return {
        key: summaryKey(row.id),
        value: summary,
        tags: [companyTag(row.id)],
      };
    });
    await this.cache.setMany(fresh, SUMMARY_TTL_SECONDS);
    return result;
  }

  /** Call after any change to the name, logo, category, city or verification state. */
  private invalidateSummary(companyId: string): Promise<void> {
    return this.cache.delByTag(companyTag(companyId));
  }

  /** Account deletion: strips contact and profile data (invoices keep their own snapshot). */
  async anonymise(tx: Tx, memberId: string): Promise<string[]> {
    const company = await tx.companyProfile.findUnique({ where: { memberId } });
    if (!company) return [];
    await tx.companyProfile.update({
      where: { id: company.id },
      data: {
        companyName: "Deleted company",
        representativeName: null,
        designation: null,
        workEmail: null,
        workEmailVerifiedAt: null,
        website: null,
        logoMediaId: null,
        about: null,
        billingAddress: Prisma.DbNull,
      },
    });
    await tx.companyRepresentativeId.deleteMany({
      where: { companyId: company.id },
    });
    await this.invalidateSummary(company.id);
    return company.logoMediaId ? [company.logoMediaId] : [];
  }

  async touchApplicantDigest(companyId: string, at: Date): Promise<void> {
    await this.db.companyProfile.update({
      where: { id: companyId },
      data: { applicantDigestAt: at },
    });
  }
}
