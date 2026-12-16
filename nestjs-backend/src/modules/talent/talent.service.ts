/**
 * Talent profiles: onboarding steps, denormalised search fields (followers,
 * rates, completeness), the minor/guardian rules and the company-facing view.
 * The only module that writes talent_* tables and social_accounts.
 */
import { Inject, Injectable } from "@nestjs/common";
import {
  type KycStatus,
  Prisma,
  type ProfileVisibility,
  type SocialPlatform,
  type TalentLink,
  type TalentMediaSlot,
  type TalentProfile,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  SOCIAL_CONNECTORS,
  type SocialConnectors,
  type SocialStats,
} from "../../core/adapters/adapters";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";
import { maskContacts, maskOptional } from "../../core/text/contact-masker";
import { nextHandleChange } from "../../core/text/handle";
import {
  defaultLinkLabel,
  profileLinkType,
} from "../../core/text/profile-links";
import { BlocksService } from "../blocks/blocks.service";
import { CatalogService } from "../catalog/catalog.service";
import { HandlesService } from "../handles/handles.service";
import { MatchingService } from "../matching/matching.service";
import { MediaService, type MediaView } from "../media/media.service";
import { MemberStateService } from "../members/member-state.service";
import type {
  BasicDto,
  CastingDto,
  CreatorDto,
  LinkDto,
  RatesDto,
  SocialDto,
} from "./dto/talent.dto";
import { ProfileViewsService } from "./profile-views.service";
import {
  ageOn,
  completeness,
  computeTalentOnboarding,
  type OnboardingStatus,
  type TalentOnboardingState,
} from "./talent.onboarding";
import {
  canCompanyView,
  followerTier,
  nextVisibility,
  SLOT_KINDS,
  SLOT_LIMITS,
} from "./talent.policy";

const FULL_INCLUDE = {
  creator: true,
  casting: true,
  socialAccounts: true,
  media: true,
  links: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
  guardianConsent: { select: { status: true, reason: true } },
} satisfies Prisma.TalentProfileInclude;

type FullTalent = Prisma.TalentProfileGetPayload<{
  include: typeof FULL_INCLUDE;
}>;

export const publicTalentCacheKey = (talentId: string) =>
  `talent:${talentId}:public:v3`;

const n = (value: bigint | null | undefined) =>
  value === null || value === undefined ? null : Number(value);

const MAX_LINKS_PER_KIND = 10;

const linkDto = (link: TalentLink) => ({
  id: link.id,
  kind: link.kind,
  label: link.label,
  url: link.url,
  type: profileLinkType(link.url),
});

/** Drops repeated reel URLs and keeps each title with its URL. */
function dedupeReels(urls: string[], titles: string[]) {
  const reels = new Map<string, string>();
  urls.forEach((url, i) => {
    if (!reels.has(url)) reels.set(url, maskContacts(titles[i] ?? "").text);
  });
  return {
    sampleReelUrls: [...reels.keys()],
    sampleReelTitles: [...reels.values()],
  };
}

/** Comparable form of a rate card (jsonb does not keep key order). */
const rateCardKey = (card: unknown): string =>
  (Array.isArray(card) ? card : [])
    .map((e: Record<string, unknown>) =>
      [e.deliverable, e.pricePaise, e.note ?? ""].join(":"),
    )
    .sort()
    .join("|");

type TalentDto = ReturnType<TalentService["baseDto"]>;
type Nullable<T, K extends keyof T> = Omit<T, K> & { [P in K]: T[P] | null };
/** What companies receive: handles and links are null until unlocked. */
export type CompanyTalentDto = Omit<TalentDto, "social" | "links"> & {
  socialLocked: boolean;
  social: Nullable<TalentDto["social"][number], "handle" | "profileUrl">[];
  links: Nullable<TalentDto["links"][number], "url">[];
};

@Injectable()
export class TalentService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogService,
    private readonly media: MediaService,
    private readonly members: MemberStateService,
    private readonly sessions: SessionService,
    private readonly cache: CacheService,
    private readonly blocks: BlocksService,
    private readonly matching: MatchingService,
    private readonly handles: HandlesService,
    private readonly profileViews: ProfileViewsService,
    @Inject(SOCIAL_CONNECTORS) private readonly connectors: SocialConnectors,
  ) {}

  async createProfile(
    tx: Tx,
    memberId: string,
    seed?: { name?: string; workEmail?: string },
  ): Promise<string> {
    const member = await tx.member.findUniqueOrThrow({
      where: { id: memberId },
      select: { firstName: true, lastName: true },
    });
    const fullName =
      seed?.name?.trim() ||
      [member.firstName, member.lastName].filter(Boolean).join(" ").trim();
    const handle = await this.handles.reserveInitial(
      tx,
      fullName || `${member.firstName} ${member.lastName}`,
      "talent",
    );
    const profile = await tx.talentProfile.create({
      data: {
        memberId,
        handle,
        ...(fullName ? { displayName: fullName } : {}),
      },
    });
    await this.handles.attach(tx, handle, { talentId: profile.id });
    return profile.id;
  }

  /** Own handle change (30-day limit); the old handle keeps redirecting. */
  async updateHandle(user: AuthUser, handle: string) {
    const talentId = this.talentIdOf(user);
    await this.handles.claim({ talentId }, handle);
    await this.cache.del(publicTalentCacheKey(talentId));
    return this.ownView(talentId);
  }

  private async load(
    talentId: string,
    client: Tx | PrismaService = this.db,
  ): Promise<FullTalent> {
    const talent = await client.talentProfile.findUnique({
      where: { id: talentId },
      include: FULL_INCLUDE,
    });
    if (!talent) throw new DomainError("PROFILE_NOT_FOUND");
    return talent;
  }

  private talentIdOf(user: AuthUser): string {
    if (!user.talentId) throw new DomainError("PROFILE_NOT_FOUND");
    return user.talentId;
  }

  // ------------------------------------------------------------------ derived state

  private async onboardingState(
    talent: FullTalent,
  ): Promise<TalentOnboardingState> {
    const tracks = await this.catalog.categoryTracks(talent.categoryCodes);
    const kycSubmitted = talent.isMinor
      ? talent.guardianConsent !== null &&
        talent.guardianConsent.status !== "REJECTED"
      : talent.kycStatus === "PENDING" || talent.kycStatus === "APPROVED";
    return {
      basic: {
        displayName: talent.displayName,
        gender: talent.gender,
        dob: talent.dob,
        cityId: talent.cityId,
        languageCount: talent.languageCodes.length,
        isMinor: talent.isMinor,
        guardianName: talent.guardianName,
      },
      categoryCount: talent.categoryCodes.length,
      tracks,
      interestCount: talent.interestCodes.length,
      creator: {
        socialAccounts: talent.socialAccounts.length,
        niches: talent.creator?.nicheCodes.length ?? 0,
        sampleReels:
          talent.media.filter((m) => m.slot === "SAMPLE_REEL").length +
          (talent.creator?.sampleReelUrls.length ?? 0),
      },
      casting: {
        heightCm: talent.casting?.heightCm ?? null,
        bodyType: talent.casting?.bodyType ?? null,
        screenAge:
          talent.casting?.screenAgeMin != null &&
          talent.casting?.screenAgeMax != null,
        castingPhotos: talent.media.filter((m) => m.slot === "CASTING_PHOTO")
          .length,
        sceneComfortConfirmed: talent.casting?.sceneComfortConfirmed ?? false,
      },
      rates: {
        minRatePaise: talent.minRatePaise,
        dayRatePaise:
          talent.dayRatePaise ?? talent.casting?.dayRatePaise ?? null,
        rateCardEntries: Array.isArray(talent.creator?.rateCard)
          ? talent.creator.rateCard.length
          : 0,
      },
      kycSubmitted,
    };
  }

  /**
   * Recomputes denormalised fields, visibility and the onboarding step after
   * any write. Called inside the write transaction.
   */
  private async recompute(tx: Tx, talentId: string): Promise<FullTalent> {
    const talent = await this.load(talentId, tx);
    const state = await this.onboardingState(talent);
    const followers = talent.socialAccounts.reduce(
      (sum, account) => sum + Number(account.followers),
      0,
    );
    const primary =
      [...talent.socialAccounts].sort((a, b) =>
        Number(b.followers - a.followers),
      )[0]?.platform ?? null;
    const rateCard = (
      Array.isArray(talent.creator?.rateCard) ? talent.creator.rateCard : []
    ) as { pricePaise: number }[];
    const cardMin =
      rateCard.length > 0
        ? Math.min(...rateCard.map((entry) => entry.pricePaise))
        : null;
    const explicitMin = n(talent.minRatePaise);
    const minRate = [cardMin, explicitMin].filter(
      (v): v is number => v !== null,
    );
    const status = computeTalentOnboarding(state);

    const updated = await tx.talentProfile.update({
      where: { id: talentId },
      data: {
        followersTotal: BigInt(followers),
        primaryPlatform: primary,
        dayRatePaise:
          talent.dayRatePaise ?? talent.casting?.dayRatePaise ?? null,
        minRatePaise: minRate.length > 0 ? BigInt(Math.min(...minRate)) : null,
        completeness: completeness(
          state,
          talent.profilePhotoMediaId !== null,
          Boolean(talent.bio),
        ),
        version: { increment: 1 },
      },
      include: FULL_INCLUDE,
    });
    await this.members.setOnboardingStep(talent.memberId, status.step, tx);
    await this.cache.del(publicTalentCacheKey(talentId));
    return updated;
  }

  async onboardingStatus(talentId: string): Promise<OnboardingStatus> {
    return computeTalentOnboarding(
      await this.onboardingState(await this.load(talentId)),
    );
  }

  // ------------------------------------------------------------------ own profile

  async getMe(user: AuthUser) {
    return this.ownDto(await this.load(this.talentIdOf(user)));
  }

  private async ownDto(talent: FullTalent) {
    const mediaIds = [
      talent.profilePhotoMediaId,
      ...talent.media.map((m) => m.mediaId),
    ].filter((id): id is string => Boolean(id));
    const views = await this.media.viewsByIds(mediaIds);
    return {
      ...this.baseDto(talent, views),
      /** Null when the handle can be changed now. */
      nextHandleChangeAt: nextHandleChange(talent.handleChangedAt),
      dob: talent.dob,
      kycStatus: talent.kycStatus,
      visibility: talent.visibility,
      isMinor: talent.isMinor,
      guardian: talent.guardianName
        ? {
            name: talent.guardianName,
            relationship: talent.guardianRelationship,
          }
        : null,
      guardianConsent: talent.guardianConsent,
      ratesNote: talent.ratesNote,
      openToOpportunities: talent.openToOpportunities,
      /** Platforms this member can connect instead of typing numbers. */
      socialConnect: talent.isMinor
        ? []
        : (Object.keys(this.connectors) as SocialPlatform[]).filter(
            (platform) => this.connectors[platform],
          ),
      completeness: talent.completeness,
      version: talent.version,
      onboarding: computeTalentOnboarding(await this.onboardingState(talent)),
    };
  }

  /** Fields shared by the owner view and the company view (never contact data). */
  baseDto(talent: FullTalent, views: Map<string, MediaView>) {
    const mediaBySlot = (slot: TalentMediaSlot) =>
      talent.media
        .filter((m) => m.slot === slot)
        .sort((a, b) => a.position - b.position)
        .map((m) => ({
          position: m.position,
          media: views.get(m.mediaId) ?? null,
        }));
    return {
      id: talent.id,
      handle: talent.handle,
      displayName: talent.displayName,
      stageName: talent.stageName,
      gender: talent.gender,
      age: talent.dob ? ageOn(talent.dob) : null,
      cityId: talent.cityId,
      bio: talent.bio,
      languageCodes: talent.languageCodes,
      categoryCodes: talent.categoryCodes,
      interestCodes: talent.interestCodes,
      profilePhoto: talent.profilePhotoMediaId
        ? (views.get(talent.profilePhotoMediaId) ?? null)
        : null,
      followersTotal: Number(talent.followersTotal),
      primaryPlatform: talent.primaryPlatform,
      minRatePaise: n(talent.minRatePaise),
      dayRatePaise: n(talent.dayRatePaise),
      currency: "INR",
      creator: talent.creator
        ? {
            nicheCodes: talent.creator.nicheCodes,
            rateCard: talent.creator.rateCard,
            audienceNotes: talent.creator.audienceNotes,
            sampleReelUrls: talent.creator.sampleReelUrls,
            sampleReelTitles: talent.creator.sampleReelTitles,
            rateCardUpdatedAt: talent.creator.rateCardUpdatedAt,
          }
        : null,
      social: talent.socialAccounts.map((account) => ({
        platform: account.platform,
        handle: account.handle,
        profileUrl: account.profileUrl,
        followers: Number(account.followers),
        avgViews: n(account.avgViews),
        engagementRate: account.engagementRate
          ? Number(account.engagementRate)
          : null,
        badge: account.verified ? "verified" : "self_reported",
      })),
      casting: talent.casting
        ? {
            heightCm: talent.casting.heightCm,
            bodyType: talent.casting.bodyType,
            screenAgeMin: talent.casting.screenAgeMin,
            screenAgeMax: talent.casting.screenAgeMax,
            sceneComfortCodes: talent.casting.sceneComfortCodes,
            skills: talent.casting.skills,
            dayRatePaise: n(talent.casting.dayRatePaise),
            showreelUrl: talent.casting.showreelUrl,
            baseCityId: talent.casting.baseCityId ?? talent.cityId,
          }
        : null,
      links: talent.links.map(linkDto),
      media: {
        castingPhotos: mediaBySlot("CASTING_PHOTO"),
        sampleReels: mediaBySlot("SAMPLE_REEL"),
        showreel: mediaBySlot("SHOWREEL"),
        portfolio: mediaBySlot("PORTFOLIO"),
      },
      kycVerified: talent.kycStatus === "APPROVED",
      lastActiveAt: talent.lastActiveAt,
    };
  }

  async updateAvailability(user: AuthUser, openToOpportunities: boolean) {
    const talentId = this.talentIdOf(user);
    await this.db.talentProfile.update({
      where: { id: talentId },
      data: { openToOpportunities },
    });
    return this.ownView(talentId);
  }

  async addLink(user: AuthUser, input: LinkDto) {
    const talentId = this.talentIdOf(user);
    const link = await runInTransaction(async (tx) => {
      // Serialises adds, so two requests cannot both take the last place.
      await tx.$queryRaw`SELECT 1 FROM talent_profiles WHERE id = ${talentId}::uuid FOR UPDATE`;
      const count = await tx.talentLink.count({
        where: { talentId, kind: input.kind },
      });
      if (count >= MAX_LINKS_PER_KIND)
        throw new DomainError("LINK_LIMIT_REACHED");
      return tx.talentLink.create({
        data: {
          talentId,
          kind: input.kind,
          url: input.url,
          label: input.label
            ? maskContacts(input.label).text.slice(0, 80)
            : defaultLinkLabel(input.url),
          position: count,
        },
      });
    });
    await this.cache.del(publicTalentCacheKey(talentId));
    return linkDto(link);
  }

  async removeLink(user: AuthUser, linkId: string): Promise<void> {
    const talentId = this.talentIdOf(user);
    const removed = await this.db.talentLink.deleteMany({
      where: { id: linkId, talentId },
    });
    if (removed.count === 0) throw new DomainError("NOT_FOUND");
    await this.cache.del(publicTalentCacheKey(talentId));
  }

  async updateBasic(user: AuthUser, input: BasicDto) {
    const talentId = this.talentIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes(
      "languageCodes",
      input.languageCodes,
      codes.languages,
    );
    this.catalog.assertCodes("cityId", [input.cityId], codes.cities);
    const dob = new Date(`${input.dob}T00:00:00.000Z`);
    const age = ageOn(dob);
    if (age < 1 || age > 100)
      throw new DomainError("VALIDATION_ERROR", {
        dob: "Enter a valid date of birth",
      });
    const isMinor = age < 18;
    if (isMinor && !input.guardian)
      throw new DomainError("GUARDIAN_DETAILS_REQUIRED");

    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: minor/DOB rules are applied in one transaction with the profile write
    const updated = await runInTransaction(async (tx) => {
      const current = await this.load(talentId, tx);
      if (
        current.kycStatus === "APPROVED" &&
        current.dob &&
        current.dob.getTime() !== dob.getTime()
      ) {
        throw new DomainError("VALIDATION_ERROR", {
          dob: "Date of birth cannot change after KYC approval",
        });
      }
      if (input.profilePhotoMediaId) {
        const [photo] = await this.media.assertUsable(
          user.id,
          [input.profilePhotoMediaId],
          ["PROFILE_PHOTO"],
          { tx },
        );
        if (isMinor && photo?.bucket === "PUBLIC_MEDIA")
          throw new DomainError("MEDIA_NOT_READY", {
            reason: "Re-upload the photo",
          });
      }
      if (isMinor) await this.detachPublicMedia(tx, current);
      const consentApproved = current.guardianConsent?.status === "APPROVED";
      await tx.talentProfile.update({
        where: { id: talentId },
        data: {
          displayName: input.displayName,
          stageName: input.stageName ?? null,
          gender: input.gender,
          dob,
          cityId: input.cityId,
          languageCodes: [...new Set(input.languageCodes)],
          bio: maskOptional(input.bio) ?? null,
          profilePhotoMediaId: input.profilePhotoMediaId ?? null,
          isMinor,
          visibility: nextVisibility(
            current.visibility,
            isMinor,
            consentApproved,
          ),
          guardianName: isMinor ? (input.guardian?.name ?? null) : null,
          guardianRelationship: isMinor
            ? (input.guardian?.relationship ?? null)
            : null,
        },
      });
      const member = await tx.member.findUnique({
        where: { id: user.id },
        select: { firstName: true, lastName: true },
      });
      if (member && !member.firstName.trim()) {
        const parts = input.displayName.trim().split(/\s+/).filter(Boolean);
        if (parts.length > 0) {
          await tx.member.update({
            where: { id: user.id },
            data: {
              firstName: parts[0],
              ...(member.lastName.trim()
                ? {}
                : { lastName: parts.slice(1).join(" ") }),
            },
          });
        }
      }
      return {
        result: await this.recompute(tx, talentId),
        minorChanged: current.isMinor !== isMinor,
      };
    });
    if (updated.minorChanged) await this.sessions.refreshMember(user.id);
    return this.ownDto(updated.result);
  }

  /** Minors' media must be private: public-bucket attachments are removed. */
  private async detachPublicMedia(tx: Tx, talent: FullTalent): Promise<void> {
    const ids = talent.media.map((m) => m.mediaId);
    if (ids.length === 0) return;
    const publicIds = (
      await tx.mediaAsset.findMany({
        where: { id: { in: ids }, bucket: "PUBLIC_MEDIA" },
        select: { id: true },
      })
    ).map((m) => m.id);
    if (publicIds.length > 0)
      await tx.talentMedia.deleteMany({
        where: { talentId: talent.id, mediaId: { in: publicIds } },
      });
  }

  async updateCategories(user: AuthUser, categoryCodes: string[]) {
    const talentId = this.talentIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes(
      "categoryCodes",
      categoryCodes,
      codes.talentCategories,
    );
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.talentProfile.update({
          where: { id: talentId },
          data: { categoryCodes: [...new Set(categoryCodes)] },
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async updateInterests(user: AuthUser, interestCodes: string[]) {
    const talentId = this.talentIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes("interestCodes", interestCodes, codes.interests);
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.talentProfile.update({
          where: { id: talentId },
          data: { interestCodes: [...new Set(interestCodes)] },
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async updateCreator(user: AuthUser, input: CreatorDto) {
    const talentId = this.talentIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes("nicheCodes", input.nicheCodes, codes.niches);
    const data = {
      nicheCodes: [...new Set(input.nicheCodes)],
      rateCard: input.rateCard.map(({ note, ...entry }) => ({
        ...entry,
        ...(note ? { note: maskContacts(note).text.slice(0, 60) } : {}),
      })) as Prisma.InputJsonValue,
      audienceNotes: maskOptional(input.audienceNotes) ?? null,
      ...dedupeReels(input.sampleReelUrls, input.sampleReelTitles),
    };
    return this.ownDto(
      await runInTransaction(async (tx) => {
        const stored = await tx.talentCreatorDetails.findUnique({
          where: { talentId },
          select: { rateCard: true },
        });
        const changed =
          rateCardKey(stored?.rateCard) !== rateCardKey(data.rateCard);
        const withDate = {
          ...data,
          ...(changed ? { rateCardUpdatedAt: new Date() } : {}),
        };
        await tx.talentCreatorDetails.upsert({
          where: { talentId },
          create: { talentId, ...withDate },
          update: withDate,
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async upsertSocial(
    user: AuthUser,
    platform: SocialPlatform,
    input: SocialDto,
  ) {
    const talentId = this.talentIdOf(user);
    const handle = maskContacts(input.handle).changed ? null : input.handle;
    if (!handle)
      throw new DomainError("VALIDATION_ERROR", {
        handle: "Enter only the handle",
      });
    const connected = await this.db.socialAccount.count({
      where: { talentId, platform, connection: "OAUTH" },
    });
    if (connected > 0)
      throw new DomainError(
        "INVALID_TRANSITION",
        undefined,
        "Disconnect this account before editing its numbers",
      );
    const data = {
      handle,
      profileUrl: input.profileUrl ?? null,
      followers: BigInt(input.followers),
      avgViews: input.avgViews == null ? null : BigInt(input.avgViews),
      engagementRate: input.engagementRate ?? null,
      connection: "MANUAL" as const,
      verified: false,
    };
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.socialAccount.upsert({
          where: { talentId_platform: { talentId, platform } },
          create: { talentId, platform, ...data },
          update: data,
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  /** Numbers and encrypted tokens of a connected account (SocialConnectService only). */
  async saveConnectedSocial(
    talentId: string,
    platform: SocialPlatform,
    stats: SocialStats,
    tokens: Pick<
      Prisma.SocialAccountUncheckedCreateInput,
      "accessTokenEnc" | "refreshTokenEnc" | "tokenExpiresAt"
    >,
  ): Promise<void> {
    const data = {
      externalId: stats.externalId,
      handle: stats.handle,
      profileUrl: stats.profileUrl,
      followers: BigInt(stats.followers),
      avgViews: stats.avgViews === null ? null : BigInt(stats.avgViews),
      engagementRate: stats.engagementRate,
      connection: "OAUTH" as const,
      verified: true,
      lastSyncedAt: new Date(),
      syncStatus: "OK",
      ...tokens,
    };
    await runInTransaction(async (tx) => {
      const taken = await tx.socialAccount.count({
        where: {
          platform,
          externalId: stats.externalId,
          connection: "OAUTH",
          talentId: { not: talentId },
        },
      });
      if (taken > 0) throw new DomainError("SOCIAL_ACCOUNT_TAKEN");
      await tx.socialAccount.upsert({
        where: { talentId_platform: { talentId, platform } },
        create: { talentId, platform, ...data },
        update: data,
      });
      await this.recompute(tx, talentId);
    });
  }

  /** The platform withdrew access: the last numbers stay, self-reported again. */
  async dropConnection(
    talentId: string,
    platform: SocialPlatform,
  ): Promise<void> {
    await runInTransaction(async (tx) => {
      await tx.socialAccount.update({
        where: { talentId_platform: { talentId, platform } },
        data: {
          connection: "MANUAL",
          verified: false,
          externalId: null,
          accessTokenEnc: null,
          refreshTokenEnc: null,
          tokenExpiresAt: null,
          syncStatus: "REVOKED",
        },
      });
      await this.recompute(tx, talentId);
    });
  }

  async deleteSocial(user: AuthUser, platform: SocialPlatform) {
    const talentId = this.talentIdOf(user);
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.socialAccount.deleteMany({ where: { talentId, platform } });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async updateCasting(user: AuthUser, input: CastingDto) {
    const talentId = this.talentIdOf(user);
    const codes = await this.catalog.codeSets();
    this.catalog.assertCodes("bodyType", [input.bodyType], codes.bodyTypes);
    this.catalog.assertCodes(
      "sceneComfortCodes",
      input.sceneComfortCodes,
      codes.sceneComfort,
    );
    if (input.baseCityId !== undefined && input.baseCityId !== null) {
      this.catalog.assertCodes("baseCityId", [input.baseCityId], codes.cities);
    }
    const data = {
      heightCm: input.heightCm,
      bodyType: input.bodyType,
      screenAgeMin: input.screenAgeMin,
      screenAgeMax: input.screenAgeMax,
      sceneComfortCodes: [...new Set(input.sceneComfortCodes)],
      sceneComfortConfirmed: true,
      skills: [
        ...new Set(input.skills.map((skill) => maskContacts(skill).text)),
      ],
      dayRatePaise:
        input.dayRatePaise == null ? null : BigInt(input.dayRatePaise),
      showreelUrl: input.showreelUrl ?? null,
      ...(input.baseCityId !== undefined
        ? { baseCityId: input.baseCityId }
        : {}),
    };
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.talentCastingDetails.upsert({
          where: { talentId },
          create: { talentId, ...data },
          update: data,
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async attachMedia(
    user: AuthUser,
    slot: TalentMediaSlot,
    position: number,
    mediaId: string,
  ) {
    const talentId = this.talentIdOf(user);
    if (position >= SLOT_LIMITS[slot])
      throw new DomainError("SLOT_INVALID", {
        maxPositions: SLOT_LIMITS[slot],
      });
    return this.ownDto(
      await runInTransaction(async (tx) => {
        const [asset] = await this.media.assertUsable(
          user.id,
          [mediaId],
          SLOT_KINDS[slot],
          { tx },
        );
        if (user.isMinor && asset?.bucket === "PUBLIC_MEDIA")
          throw new DomainError("MEDIA_NOT_READY", {
            reason: "Re-upload this file",
          });
        await tx.talentMedia.deleteMany({
          where: { talentId, OR: [{ slot, position }, { mediaId }] },
        });
        await tx.talentMedia.create({
          data: { talentId, mediaId, slot, position },
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async detachMedia(user: AuthUser, slot: TalentMediaSlot, position: number) {
    const talentId = this.talentIdOf(user);
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.talentMedia.deleteMany({
          where: { talentId, slot, position },
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async updateRates(user: AuthUser, input: RatesDto) {
    const talentId = this.talentIdOf(user);
    return this.ownDto(
      await runInTransaction(async (tx) => {
        await tx.talentProfile.update({
          where: { id: talentId },
          data: {
            minRatePaise:
              input.minRatePaise == null ? null : BigInt(input.minRatePaise),
            dayRatePaise:
              input.dayRatePaise == null ? null : BigInt(input.dayRatePaise),
            ratesNote: maskOptional(input.ratesNote) ?? null,
          },
        });
        return this.recompute(tx, talentId);
      }),
    );
  }

  async rateSuggestions(user: AuthUser) {
    const talent = await this.load(this.talentIdOf(user));
    const tier = followerTier(Number(talent.followersTotal));
    const rows = await this.db.rateBenchmark.findMany({
      where: {
        categoryCode: { in: talent.categoryCodes },
        followerTier: tier,
        OR: [{ cityId: talent.cityId }, { cityId: null }],
      },
    });
    const best = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const existing = best.get(row.categoryCode);
      if (!existing || (existing.cityId === null && row.cityId !== null))
        best.set(row.categoryCode, row);
    }
    return {
      followerTier: tier,
      currency: "INR",
      suggestions: [...best.values()].map((row) => ({
        categoryCode: row.categoryCode,
        minPaise: Number(row.minPaise),
        maxPaise: Number(row.maxPaise),
        scope: row.cityId === null ? "national" : "city",
      })),
    };
  }

  // ------------------------------------------------------------------ company view

  /** Company-facing profile; 404 when not visible to this viewer (BOLA-safe). */
  async viewAsCompany(viewer: AuthUser, talentId: string) {
    const talent = await this.db.talentProfile.findUnique({
      where: { id: talentId },
      select: { id: true, memberId: true, visibility: true, isMinor: true },
    });
    if (!talent) throw new DomainError("TALENT_NOT_FOUND");
    const blocked =
      !!viewer.companyId &&
      (await this.blocks.blockedPeersOfCompany(viewer.companyId)).includes(
        talent.memberId,
      );
    if (!canCompanyView({ ...talent, blocked }, viewer))
      throw new DomainError("TALENT_NOT_FOUND");
    const dto = await this.cachedDto(talentId);
    const unlocked = await this.unlockedTalents(viewer.companyId, [talentId]);
    return this.redact(dto, unlocked.has(talentId));
  }

  private cachedDto(talentId: string): Promise<TalentDto> {
    return this.cache.getOrSet(
      publicTalentCacheKey(talentId),
      300,
      async () => {
        const full = await this.load(talentId);
        const ids = [
          full.profilePhotoMediaId,
          ...full.media.map((m) => m.mediaId),
        ].filter((id): id is string => Boolean(id));
        return this.baseDto(full, await this.media.viewsByIds(ids));
      },
    );
  }

  /**
   * Logged-out `/@handle` page. The caller has checked visibility (adults
   * only). Never includes social handles, links, rates, DOB, gender or
   * guardian data, which stay behind sign-in and the paid unlock.
   */
  async publicView(talentId: string) {
    const dto = await this.cachedDto(talentId);
    return {
      id: dto.id,
      handle: dto.handle,
      displayName: dto.displayName,
      stageName: dto.stageName,
      profilePhoto: dto.profilePhoto,
      cityId: dto.cityId,
      bio: dto.bio,
      languageCodes: dto.languageCodes,
      categoryCodes: dto.categoryCodes,
      nicheCodes: dto.creator?.nicheCodes ?? [],
      followerTier:
        dto.followersTotal > 0 ? followerTier(dto.followersTotal) : null,
      primaryPlatform: dto.primaryPlatform,
      media: {
        castingPhotos: dto.media.castingPhotos,
        showreel: dto.media.showreel,
        portfolio: dto.media.portfolio,
      },
      kycVerified: dto.kycVerified,
    };
  }

  async getStats(user: AuthUser) {
    return this.profileViews.stats(this.talentIdOf(user));
  }

  /** `viewAsCompany` plus the match with one of the company's posts. */
  async profileForCompany(
    viewer: AuthUser,
    talentId: string,
    listingId?: string,
  ) {
    const profile = await this.viewAsCompany(viewer, talentId);
    void this.profileViews.record(talentId, viewer.id);
    const listing = await this.matching.companyListing(
      viewer.companyId as string,
      listingId,
    );
    const percents = await this.matching.percents(listing, [talentId]);
    return {
      ...profile,
      matchPercent: percents.get(talentId) ?? null,
      responseMinutes: await this.responseMinutes(talentId),
    };
  }

  /** Median minutes to the first reply, over the last 20 answered conversations. */
  private async responseMinutes(talentId: string): Promise<number | null> {
    const [row] = await this.db.$queryRaw<
      { answered: number; minutes: number | null }[]
    >`
      SELECT count(*)::int AS answered,
             (percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes))::float8 AS minutes
        FROM (SELECT EXTRACT(EPOCH FROM (first_talent_reply_at - first_company_msg_at)) / 60 AS minutes
                FROM chat_threads
               WHERE talent_id = ${talentId}::uuid
                 AND first_talent_reply_at IS NOT NULL AND first_company_msg_at IS NOT NULL
               ORDER BY first_talent_reply_at DESC LIMIT 20) replies`;
    if (!row || row.answered < 3 || row.minutes === null) return null;
    return Math.max(0, Math.round(row.minutes));
  }

  /** Talents this company has an unlocked, not refunded, conversation with. */
  private async unlockedTalents(
    companyId: string | null,
    talentIds: string[],
  ): Promise<Set<string>> {
    if (!companyId || talentIds.length === 0) return new Set();
    const rows = await this.db.chatThread.findMany({
      where: {
        companyId,
        talentId: { in: talentIds },
        refundStatus: { not: "REFUNDED" },
      },
      select: { talentId: true },
      distinct: ["talentId"],
    });
    return new Set(rows.map((row) => row.talentId));
  }

  /**
   * Handles and links stay hidden until the company unlocked this talent.
   * Returns a copy: the cached profile is shared by every company.
   */
  private redact(dto: TalentDto, unlocked: boolean): CompanyTalentDto {
    if (unlocked) return { ...dto, socialLocked: false };
    return {
      ...dto,
      socialLocked: true,
      social: dto.social.map((s) => ({ ...s, handle: null, profileUrl: null })),
      links: dto.links.map((l) => ({ ...l, url: null })),
    };
  }

  /**
   * Batched `viewAsCompany` for lists (shortlists, applicants): one profile
   * query, one block query, one MGET, and one query set for the cache misses.
   * Talents the viewer may not see are absent from the map.
   */
  async viewManyAsCompany(viewer: AuthUser, talentIds: string[]) {
    const profiles = await this.sharedProfiles(viewer, talentIds);
    const unlocked = await this.unlockedTalents(viewer.companyId, [
      ...profiles.keys(),
    ]);
    const result = new Map<string, CompanyTalentDto>();
    for (const [id, dto] of profiles)
      result.set(id, this.redact(dto, unlocked.has(id)));
    return result;
  }

  /** The cached, not yet redacted profiles this viewer may see. */
  private async sharedProfiles(viewer: AuthUser, talentIds: string[]) {
    type Dto = TalentDto;
    const result = new Map<string, Dto>();
    const ids = [...new Set(talentIds)];
    if (ids.length === 0) return result;
    const rows = await this.db.talentProfile.findMany({
      where: { id: { in: ids } },
      select: { id: true, memberId: true, visibility: true, isMinor: true },
    });
    const blocked = new Set(
      viewer.companyId
        ? await this.blocks.blockedPeersOfCompany(viewer.companyId)
        : [],
    );
    const visible = rows
      .filter((row) =>
        canCompanyView({ ...row, blocked: blocked.has(row.memberId) }, viewer),
      )
      .map((row) => row.id);
    const cached = await this.cache.getMany<Dto>(
      visible.map(publicTalentCacheKey),
    );
    const misses: string[] = [];
    visible.forEach((id, index) => {
      const hit = cached[index];
      if (hit) result.set(id, hit);
      else misses.push(id);
    });
    if (misses.length === 0) return result;
    const fulls = await this.db.talentProfile.findMany({
      where: { id: { in: misses } },
      include: FULL_INCLUDE,
    });
    const views = await this.media.viewsByIds(
      fulls.flatMap((full) => [
        ...(full.profilePhotoMediaId ? [full.profilePhotoMediaId] : []),
        ...full.media.map((m) => m.mediaId),
      ]),
    );
    const fresh = fulls.map((full) => {
      const dto = this.baseDto(full, views);
      result.set(full.id, dto);
      return { key: publicTalentCacheKey(full.id), value: dto };
    });
    await this.cache.setMany(fresh, 300);
    return result;
  }

  // ------------------------------------------------------------------ internal API

  async byId(talentId: string): Promise<TalentProfile | null> {
    return this.db.talentProfile.findUnique({ where: { id: talentId } });
  }

  /** Display names (stage name first) for many talents in one query. */
  async namesByIds(talentIds: string[]): Promise<Map<string, string>> {
    const rows = await this.db.talentProfile.findMany({
      where: { id: { in: [...new Set(talentIds)] } },
      select: { id: true, displayName: true, stageName: true },
    });
    return new Map(
      rows.map((row) => [row.id, row.stageName || row.displayName || ""]),
    );
  }

  /** Profile photos of many talents (two queries). */
  async photosByIds(talentIds: string[]): Promise<Map<string, MediaView>> {
    const rows = await this.db.talentProfile.findMany({
      where: {
        id: { in: [...new Set(talentIds)] },
        profilePhotoMediaId: { not: null },
      },
      select: { id: true, profilePhotoMediaId: true },
    });
    const views = await this.media.viewsByIds(
      rows.map((row) => row.profilePhotoMediaId as string),
    );
    const result = new Map<string, MediaView>();
    for (const row of rows) {
      const view = views.get(row.profilePhotoMediaId as string);
      if (view) result.set(row.id, view);
    }
    return result;
  }

  /** Key profile fields frozen into an application (`profile_snapshot`). */
  async applicationSnapshot(talentId: string): Promise<Prisma.InputJsonValue> {
    const talent = await this.load(talentId);
    return JSON.parse(
      JSON.stringify({
        displayName: talent.displayName,
        stageName: talent.stageName,
        gender: talent.gender,
        age: talent.dob ? ageOn(talent.dob) : null,
        cityId: talent.cityId,
        languageCodes: talent.languageCodes,
        categoryCodes: talent.categoryCodes,
        followersTotal: Number(talent.followersTotal),
        primaryPlatform: talent.primaryPlatform,
        heightCm: talent.casting?.heightCm ?? null,
        screenAgeMin: talent.casting?.screenAgeMin ?? null,
        screenAgeMax: talent.casting?.screenAgeMax ?? null,
        kycStatus: talent.kycStatus,
        isMinor: talent.isMinor,
        profilePhotoMediaId: talent.profilePhotoMediaId,
      }),
    ) as Prisma.InputJsonValue;
  }

  async setKycStatus(
    tx: Tx,
    talentId: string,
    status: KycStatus,
  ): Promise<void> {
    await tx.talentProfile.update({
      where: { id: talentId },
      data: { kycStatus: status },
    });
    await this.recompute(tx, talentId);
  }

  /** Re-derives the onboarding step after a guardian-consent submission. */
  async syncOnboarding(tx: Tx, talentId: string): Promise<void> {
    await this.recompute(tx, talentId);
  }

  /** Blocking hides the profile; reactivation restores what the consent rules allow. */
  async applyMemberStatus(
    tx: Tx,
    memberId: string,
    status: "ACTIVE" | "SUSPENDED" | "BLOCKED",
  ): Promise<void> {
    const talent = await tx.talentProfile.findUnique({
      where: { memberId },
      select: {
        id: true,
        visibility: true,
        isMinor: true,
        guardianConsent: { select: { status: true } },
      },
    });
    if (!talent) return;
    if (status === "BLOCKED")
      await this.setVisibility(tx, talent.id, "HIDDEN_BY_ADMIN");
    if (status === "ACTIVE" && talent.visibility === "HIDDEN_BY_ADMIN") {
      const consentApproved = talent.guardianConsent?.status === "APPROVED";
      await this.setVisibility(
        tx,
        talent.id,
        talent.isMinor && !consentApproved
          ? "HIDDEN_PENDING_CONSENT"
          : "VISIBLE",
      );
    }
  }

  async setVisibility(
    tx: Tx,
    talentId: string,
    visibility: ProfileVisibility,
  ): Promise<void> {
    await tx.talentProfile.update({
      where: { id: talentId },
      data: { visibility },
    });
    await this.cache.del(publicTalentCacheKey(talentId));
  }

  /** Minors who have turned 18 (daily `minors.birthday`). */
  async minorsTurnedAdult(
    limit = 500,
  ): Promise<{ id: string; memberId: string }[]> {
    const rows = await this.db.talentProfile.findMany({
      where: { isMinor: true, dob: { not: null } },
      select: { id: true, memberId: true, dob: true },
      orderBy: { dob: "asc" },
      take: limit,
    });
    return rows
      .filter((row) => row.dob && ageOn(row.dob) >= 18)
      .map(({ id, memberId }) => ({ id, memberId }));
  }

  /** Hand-over prerequisites; the KYC check itself is done by the verification module. */
  async assertHandoverEligible(
    user: AuthUser,
  ): Promise<{ talentId: string; dob: Date }> {
    const talent = await this.load(this.talentIdOf(user));
    if (!talent.isMinor) throw new DomainError("NOT_A_MINOR");
    if (!talent.dob || ageOn(talent.dob) < 18)
      throw new DomainError("STILL_A_MINOR");
    return { talentId: talent.id, dob: talent.dob };
  }

  /** Switches the account to adult mode after the talent's own KYC is approved. */
  async finishAdultHandover(tx: Tx, talentId: string): Promise<void> {
    const talent = await this.load(talentId, tx);
    await tx.talentProfile.update({
      where: { id: talentId },
      data: {
        isMinor: false,
        guardianName: null,
        guardianRelationship: null,
        kycStatus: "APPROVED",
        visibility: nextVisibility(talent.visibility, false, true),
      },
    });
    await this.recompute(tx, talentId);
  }

  async ownView(talentId: string) {
    return this.ownDto(await this.load(talentId));
  }

  /** Profile attributes used for feed ranking (not used at all for minors). */
  async feedProfile(talentId: string) {
    const talent = await this.db.talentProfile.findUnique({
      where: { id: talentId },
      select: {
        categoryCodes: true,
        languageCodes: true,
        cityId: true,
        isMinor: true,
        creator: { select: { nicheCodes: true } },
      },
    });
    if (!talent) throw new DomainError("PROFILE_NOT_FOUND");
    return {
      isMinor: talent.isMinor,
      categoryCodes: talent.categoryCodes,
      languageCodes: talent.languageCodes,
      cityId: talent.cityId,
      nicheCodes: talent.creator?.nicheCodes ?? [],
    };
  }

  /**
   * Members to tell about a newly published listing: visible adults whose
   * categories, languages and city overlap (minors are never profiled, DPDP).
   */
  async matchingMembers(
    criteria: {
      categoryCodes: string[];
      languageCodes: string[];
      cityIds: number[];
      isRemote: boolean;
    },
    afterId: string | null,
    limit: number,
  ): Promise<{ id: string; memberId: string }[]> {
    if (criteria.categoryCodes.length === 0) return [];
    return this.db.$queryRaw<{ id: string; memberId: string }[]>`
      SELECT tp.id, tp.member_id AS "memberId"
        FROM talent_profiles tp
        JOIN "Member" m ON m.id = tp.member_id AND m.status = 'ACTIVE'
       WHERE tp.visibility = 'VISIBLE' AND NOT tp.is_minor
         AND tp.category_codes && ${criteria.categoryCodes}::text[]
         AND (cardinality(${criteria.languageCodes}::text[]) = 0 OR tp.language_codes && ${criteria.languageCodes}::text[])
         AND (${criteria.isRemote} OR tp.city_id = ANY(${criteria.cityIds}::int[]))
         ${afterId ? Prisma.sql`AND tp.id > ${afterId}::uuid` : Prisma.empty}
       ORDER BY tp.id
       LIMIT ${limit}`;
  }

  /** Account deletion: strips personal data; returns media ids to purge. */
  async anonymise(tx: Tx, memberId: string): Promise<string[]> {
    const talent = await tx.talentProfile.findUnique({
      where: { memberId },
      include: { media: true },
    });
    if (!talent) return [];
    const mediaIds = [
      talent.profilePhotoMediaId,
      ...talent.media.map((m) => m.mediaId),
    ].filter((id): id is string => Boolean(id));
    await tx.talentMedia.deleteMany({ where: { talentId: talent.id } });
    await tx.socialAccount.deleteMany({ where: { talentId: talent.id } });
    await tx.talentLink.deleteMany({ where: { talentId: talent.id } });
    await tx.talentCreatorDetails.deleteMany({
      where: { talentId: talent.id },
    });
    await tx.talentCastingDetails.deleteMany({
      where: { talentId: talent.id },
    });
    await tx.talentProfile.update({
      where: { id: talent.id },
      data: {
        displayName: "Deleted user",
        stageName: null,
        bio: null,
        dob: null,
        gender: null,
        cityId: null,
        languageCodes: [],
        categoryCodes: [],
        interestCodes: [],
        profilePhotoMediaId: null,
        guardianName: null,
        guardianRelationship: null,
        visibility: "HIDDEN_BY_USER",
        followersTotal: 0n,
        minRatePaise: null,
        dayRatePaise: null,
        ratesNote: null,
        completeness: 0,
      },
    });
    await this.cache.del(publicTalentCacheKey(talent.id));
    return mediaIds;
  }

  async talentIdForMember(memberId: string): Promise<string | null> {
    const row = await this.db.talentProfile.findUnique({
      where: { memberId },
      select: { id: true },
    });
    return row?.id ?? null;
  }

  async memberIdFor(talentId: string): Promise<string | null> {
    const row = await this.db.talentProfile.findUnique({
      where: { id: talentId },
      select: { memberId: true },
    });
    return row?.memberId ?? null;
  }

  async mediaIdsOf(talentId: string): Promise<string[]> {
    const talent = await this.load(talentId);
    return [
      talent.profilePhotoMediaId,
      ...talent.media.map((m) => m.mediaId),
    ].filter((id): id is string => Boolean(id));
  }
}
