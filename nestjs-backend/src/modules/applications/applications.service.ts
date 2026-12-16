/**
 * Applications, timeline, negotiation and audition videos (M5.3–M5.5).
 * The only module that writes applications, application_events,
 * negotiations and audition_videos.
 */
import { Injectable, Optional } from "@nestjs/common";
import type { Application, ApplicationStatus, Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import {
  companyRoom,
  RealtimeService,
} from "../../core/realtime/realtime.service";
import { toCsv } from "../../core/text/csv";
import { maskOptional } from "../../core/text/contact-masker";
import { EntitlementsService } from "../billing/entitlements.service";
import { BlocksService } from "../blocks/blocks.service";
import { CatalogService } from "../catalog/catalog.service";
import { CompanyDirectoryService } from "../company/company-directory.service";
import { CompanyService } from "../company/company.service";
import {
  ListingsService,
  type ListingWithRelations,
} from "../listings/listings.service";
import { MatchingService, toMatchListing } from "../matching/matching.service";
import { MediaService } from "../media/media.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";
import { dobForAge } from "../talent/talent-search.service";
import {
  APPLICATION_TRANSITIONS,
  type ApplicationAction,
  isPaidWork,
  roleFits,
} from "./applications.transitions";
import type {
  ApplicantsQuery,
  ApplyDto,
  MineApplicationsQuery,
} from "./dto/applications.dto";

export const DISCLOSURE_CODES = {
  ad: "ASCI_AD",
  scene: "SCENE_DISCLOSURE",
  guardianNotice: "GUARDIAN_NOTICE",
} as const;

const MAX_EXPORT_ROWS = 5_000;
const countsKey = (listingId: string) => `applicants:counts:${listingId}`;
const n = (value: bigint | null) => (value === null ? null : Number(value));
const todayIst = () =>
  new Date(new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10));

/** Filters of the applicants list that look at the talent. */
function applicantTalentWhere(
  user: AuthUser,
  blocked: string[],
  query: ApplicantsQuery,
): Prisma.TalentProfileWhereInput {
  const range = (min?: number, max?: number) => ({
    ...(min === undefined ? {} : { gte: BigInt(min) }),
    ...(max === undefined ? {} : { lte: BigInt(max) }),
  });
  const and: Prisma.TalentProfileWhereInput[] = [];
  if (!user.companyVerified) and.push({ isMinor: false });
  if (blocked.length > 0) and.push({ memberId: { notIn: blocked } });
  if (query.q)
    and.push({
      OR: [
        { displayName: { contains: query.q, mode: "insensitive" } },
        { stageName: { contains: query.q, mode: "insensitive" } },
      ],
    });
  if (query.verified === "true") and.push({ kycStatus: "APPROVED" });
  if (query.city) and.push({ cityId: query.city });
  if (query.languages?.length)
    and.push({ languageCodes: { hasSome: query.languages } });
  if (query.gender) and.push({ gender: query.gender });
  if (query.ageMin !== undefined)
    and.push({ dob: { lte: new Date(dobForAge(query.ageMin, "max")) } });
  if (query.ageMax !== undefined)
    and.push({ dob: { gte: new Date(dobForAge(query.ageMax, "min")) } });
  if (query.followersMin !== undefined || query.followersMax !== undefined)
    and.push({ followersTotal: range(query.followersMin, query.followersMax) });
  if (query.rateMin !== undefined || query.rateMax !== undefined) {
    const rate = range(query.rateMin, query.rateMax);
    and.push({
      OR: [{ minRatePaise: rate }, { minRatePaise: null, dayRatePaise: rate }],
    });
  }
  return { AND: and };
}

/** Engagement of the primary platform, else of the largest account that has one. */
function engagementOf(talent: {
  primaryPlatform: string | null;
  socialAccounts: {
    platform: string;
    engagementRate: Prisma.Decimal | null;
  }[];
}): number | null {
  const known = talent.socialAccounts.filter((a) => a.engagementRate !== null);
  const best =
    known.find((a) => a.platform === talent.primaryPlatform) ?? known[0];
  return best ? Number(best.engagementRate) : null;
}

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly db: PrismaService,
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly directory: CompanyDirectoryService,
    private readonly media: MediaService,
    private readonly catalog: CatalogService,
    private readonly blocks: BlocksService,
    private readonly outbox: OutboxWriter,
    private readonly cache: CacheService,
    private readonly matching: MatchingService,
    private readonly entitlements: EntitlementsService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  // ------------------------------------------------------------------ apply

  private async assertDisclosures(
    listing: ListingWithRelations,
    input: ApplyDto,
    childRole: boolean,
  ) {
    const missing: Record<string, string> = {};
    const now = new Date();
    const accepted: Partial<
      Pick<
        Application,
        | "adDisclosureVersion"
        | "adDisclosureAcceptedAt"
        | "sceneDisclosureVersion"
        | "sceneDisclosureAcceptedAt"
        | "guardianNoticeAckAt"
      >
    > = {};
    if (listing.type === "COLLAB") {
      const version =
        (await this.catalog.disclosureVersion(DISCLOSURE_CODES.ad)) ?? 1;
      if (input.disclosures.ad !== version)
        missing["disclosures.ad"] =
          `Accept the #ad disclosure (version ${version})`;
      accepted.adDisclosureVersion = version;
      accepted.adDisclosureAcceptedAt = now;
    } else {
      const version =
        (await this.catalog.disclosureVersion(DISCLOSURE_CODES.scene)) ?? 1;
      if (input.disclosures.scene !== version)
        missing["disclosures.scene"] =
          `Accept the scene disclosure (version ${version})`;
      accepted.sceneDisclosureVersion = version;
      accepted.sceneDisclosureAcceptedAt = now;
    }
    if (childRole) {
      if (input.disclosures.guardianNotice !== true)
        missing["disclosures.guardianNotice"] =
          "Acknowledge the on-set guardian notice";
      accepted.guardianNoticeAckAt = now;
    }
    if (Object.keys(missing).length > 0)
      throw new DomainError("DISCLOSURE_REQUIRED", missing);
    return accepted;
  }

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: eligibility rules are checked in the documented PRD order
  private async assertCanApply(
    user: AuthUser,
    listing: ListingWithRelations,
    input: ApplyDto,
  ) {
    const talent = await this.talent.byId(user.talentId as string);
    if (!talent) throw new DomainError("PROFILE_NOT_FOUND");
    // Accounts are approved by hand: applying waits for an admin-approved ID.
    if (talent.kycStatus !== "APPROVED")
      throw new DomainError("KYC_NOT_APPROVED", {
        kycStatus: talent.kycStatus,
      });
    if (talent.visibility !== "VISIBLE") {
      throw new DomainError(
        talent.isMinor ? "GUARDIAN_CONSENT_REQUIRED" : "FORBIDDEN",
      );
    }
    if (listing.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
    if (
      !listing.acceptingApplications ||
      (listing.applyBy && listing.applyBy < todayIst())
    ) {
      throw new DomainError("APPLICATIONS_CLOSED");
    }
    const company = await this.company.byId(listing.companyId);
    if (
      !company ||
      (await this.blocks.blockedPeersOfCompany(listing.companyId)).includes(
        user.id,
      )
    )
      throw new DomainError("LISTING_NOT_FOUND");

    const role = input.roleId
      ? (listing.roles.find((r) => r.id === input.roleId) ?? null)
      : null;
    if (listing.type === "CASTING" && !role)
      throw new DomainError("ROLE_REQUIRED");
    if (listing.type === "COLLAB" && input.roleId)
      throw new DomainError("VALIDATION_ERROR", {
        roleId: "Collaborations have no roles",
      });
    if (!roleFits({ talentIsMinor: talent.isMinor, role }))
      throw new DomainError("ROLE_NOT_ELIGIBLE");
    if (role?.auditionRequired && !input.auditionMediaId)
      throw new DomainError("AUDITION_REQUIRED");
    if (input.auditionMediaId) {
      await this.media.assertUsable(
        user.id,
        [input.auditionMediaId],
        ["AUDITION"],
        { allowProcessing: true },
      );
    }
    return { talent, role };
  }

  async apply(user: AuthUser, input: ApplyDto) {
    const listing = await this.listings.load(input.listingId);
    const { talent, role } = await this.assertCanApply(user, listing, input);
    const accepted = await this.assertDisclosures(
      listing,
      input,
      role?.isChildRole ?? false,
    );
    const snapshot = await this.talent.applicationSnapshot(talent.id);

    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: eligibility rules are checked in the documented PRD order
    const application = await runInTransaction(async (tx) => {
      const created = await tx.application.create({
        data: {
          listingId: listing.id,
          roleId: role?.id ?? null,
          talentId: talent.id,
          companyId: listing.companyId,
          quotePaise:
            input.quotePaise === undefined ? null : BigInt(input.quotePaise),
          pitch: maskOptional(input.pitch) ?? null,
          availableFrom: input.availableFrom
            ? new Date(`${input.availableFrom}T00:00:00.000Z`)
            : null,
          availableTo: input.availableTo
            ? new Date(`${input.availableTo}T00:00:00.000Z`)
            : null,
          profileSnapshot: snapshot,
          ...accepted,
        },
      });
      await tx.applicationEvent.create({
        data: {
          applicationId: created.id,
          toStatus: "APPLIED",
          actorMemberId: user.id,
          actorKind: "TALENT",
        },
      });
      if (input.auditionMediaId) {
        const used = await tx.auditionVideo.findUnique({
          where: { mediaId: input.auditionMediaId },
        });
        if (used?.applicationId) {
          throw new DomainError("VALIDATION_ERROR", {
            auditionMediaId: "Upload a new audition video for each application",
          });
        }
        const audition = used
          ? await tx.auditionVideo.update({
              where: { id: used.id },
              data: { applicationId: created.id, status: "SUBMITTED" },
            })
          : await tx.auditionVideo.create({
              data: {
                applicationId: created.id,
                talentId: talent.id,
                mediaId: input.auditionMediaId,
                status: "SUBMITTED",
              },
            });
        await tx.application.update({
          where: { id: created.id },
          data: { auditionVideoId: audition.id },
        });
      }
      if (input.negotiation) {
        await tx.negotiation.create({
          data: {
            applicationId: created.id,
            requestedPaise: BigInt(input.negotiation.requestedPaise),
            reason: maskOptional(input.negotiation.reason) ?? null,
          },
        });
      }
      await this.outbox.add(tx, {
        type: "application.created",
        aggregateType: "application",
        aggregateId: created.id,
        payload: { listingId: listing.id, companyId: listing.companyId },
        notify: (
          await this.directory.activeMemberIds(listing.companyId, tx)
        ).flatMap((memberId) => [
          notify(
            memberId,
            "application.received",
            { listingTitle: listing.title },
            DEEP_LINKS.application(created.id),
          ),
          ...(input.negotiation
            ? [
                notify(
                  memberId,
                  "negotiation.requested",
                  { listingTitle: listing.title },
                  DEEP_LINKS.application(created.id),
                ),
              ]
            : []),
        ]),
      });
      return created;
    });
    await this.cache.del(countsKey(listing.id));
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "APPLICATION", targetId: application.id },
    );
    return this.talentView(user, application.id);
  }

  // ------------------------------------------------------------------ reads

  private async loadForTalent(user: AuthUser, applicationId: string) {
    const application = await this.db.application.findUnique({
      where: { id: applicationId },
    });
    if (!application || application.talentId !== user.talentId)
      throw new DomainError("APPLICATION_NOT_FOUND");
    return application;
  }

  private async loadForCompany(
    user: AuthUser,
    applicationId: string,
    client: Tx | PrismaService = this.db,
  ) {
    const application = await client.application.findUnique({
      where: { id: applicationId },
    });
    if (!application || application.companyId !== user.companyId)
      throw new DomainError("APPLICATION_NOT_FOUND");
    return application;
  }

  private async negotiations(applicationId: string) {
    const rows = await this.db.negotiation.findMany({
      where: { applicationId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({
      id: row.id,
      requestedPaise: Number(row.requestedPaise),
      reason: row.reason,
      status: row.status,
      respondedAt: row.respondedAt,
      createdAt: row.createdAt,
    }));
  }

  private baseDto(application: Application) {
    return {
      id: application.id,
      listingId: application.listingId,
      roleId: application.roleId,
      status: application.status,
      quotePaise: n(application.quotePaise),
      agreedPaise: n(application.agreedPaise),
      pitch: application.pitch,
      availableFrom: application.availableFrom,
      availableTo: application.availableTo,
      currency: "INR",
      reviewedAt: application.reviewedAt,
      shortlistedAt: application.shortlistedAt,
      selectedAt: application.selectedAt,
      declinedAt: application.declinedAt,
      withdrawnAt: application.withdrawnAt,
      completedAt: application.completedAt,
      createdAt: application.createdAt,
      updatedAt: application.updatedAt,
    };
  }

  private async auditionDto(application: Application) {
    if (!application.auditionVideoId) return null;
    const audition = await this.db.auditionVideo.findUnique({
      where: { id: application.auditionVideoId },
    });
    return audition
      ? {
          id: audition.id,
          status: audition.status,
          mediaId: audition.mediaId,
          firstViewedAt: audition.firstViewedAt,
        }
      : null;
  }

  async talentView(user: AuthUser, applicationId: string) {
    const application = await this.loadForTalent(user, applicationId);
    const listing = await this.listings.cachedDto(application.listingId);
    return {
      ...this.baseDto(application),
      declineReason: application.declineReason,
      listing: {
        id: listing.id,
        title: listing.title,
        type: listing.type,
        company: listing.company,
        status: listing.status,
      },
      audition: await this.auditionDto(application),
      negotiations: await this.negotiations(application.id),
    };
  }

  /** Company view: snapshot at apply time + live profile + audition + negotiations. */
  async companyView(user: AuthUser, applicationId: string) {
    const application = await this.loadForCompany(user, applicationId);
    if (!application.reviewedAt)
      // Raw: opening an application must not change its `updated_at`.
      await this.db.$executeRaw`
        UPDATE applications SET reviewed_at = now()
         WHERE id = ${applicationId}::uuid AND reviewed_at IS NULL`;
    const talentMember = await this.talent.memberIdFor(application.talentId);
    const live = await this.talent
      .viewAsCompany(user, application.talentId)
      .catch(() => null);
    return {
      ...this.baseDto(application),
      talentId: application.talentId,
      talentMemberId: talentMember,
      profileSnapshot: application.profileSnapshot,
      profile: live,
      audition: await this.auditionDto(application),
      negotiations: await this.negotiations(application.id),
      declineReason: application.declineReason,
    };
  }

  async view(user: AuthUser, applicationId: string) {
    return user.accountType === "COMPANY"
      ? this.companyView(user, applicationId)
      : this.talentView(user, applicationId);
  }

  async timeline(user: AuthUser, applicationId: string) {
    if (user.accountType === "COMPANY")
      await this.loadForCompany(user, applicationId);
    else await this.loadForTalent(user, applicationId);
    const events = await this.db.applicationEvent.findMany({
      where: { applicationId },
      orderBy: { id: "asc" },
    });
    return events.map((event) => ({
      id: event.id.toString(),
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      actorKind: event.actorKind,
      note: event.note,
      createdAt: event.createdAt,
    }));
  }

  async mine(user: AuthUser, query: MineApplicationsQuery) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db.application.findMany({
      where: {
        talentId: user.talentId as string,
        ...(query.status ? { status: query.status } : {}),
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.at) } },
                { createdAt: new Date(after.at), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      include: {
        listing: {
          select: {
            title: true,
            type: true,
            companyId: true,
            status: true,
            shootStart: true,
            shootEnd: true,
            company: { select: { companyName: true } },
          },
        },
        negotiations: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, requestedPaise: true },
        },
      },
    });
    const auditionIds = rows
      .map((row) => row.auditionVideoId)
      .filter((id): id is string => id !== null);
    const auditions = new Map(
      auditionIds.length === 0
        ? []
        : (
            await this.db.auditionVideo.findMany({
              where: { id: { in: auditionIds } },
              select: { id: true, status: true },
            })
          ).map((audition) => [audition.id, audition.status]),
    );
    return toPage(
      rows,
      query.limit,
      (row) => {
        const negotiation = row.negotiations[0];
        return {
          ...this.baseDto(row),
          listing: {
            title: row.listing.title,
            type: row.listing.type,
            status: row.listing.status,
            companyName: row.listing.company.companyName,
            shootStart: row.listing.shootStart,
            shootEnd: row.listing.shootEnd,
          },
          negotiation: negotiation
            ? {
                status: negotiation.status,
                requestedPaise: Number(negotiation.requestedPaise),
              }
            : null,
          auditionStatus: row.auditionVideoId
            ? (auditions.get(row.auditionVideoId) ?? null)
            : null,
        };
      },
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  async counts(listingId: string): Promise<Record<ApplicationStatus, number>> {
    return this.cache.getOrSet(countsKey(listingId), 30, async () => {
      const grouped = await this.db.application.groupBy({
        by: ["status"],
        where: { listingId },
        _count: { _all: true },
      });
      const counts: Record<ApplicationStatus, number> = {
        APPLIED: 0,
        SHORTLISTED: 0,
        SELECTED: 0,
        DECLINED: 0,
        WITHDRAWN: 0,
      };
      for (const row of grouped) counts[row.status] = row._count._all;
      return counts;
    });
  }

  /** Applicants of the company's own listing; minors hidden from unverified companies, blocks hidden. */
  async applicants(user: AuthUser, listingId: string, query: ApplicantsQuery) {
    const listing = await this.listings.loadOwned(user, listingId);
    const blocked = await this.blocks.blockedPeersOfCompany(listing.companyId);
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const where: Prisma.ApplicationWhereInput = {
      listingId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.roleId ? { roleId: query.roleId } : {}),
      talent: applicantTalentWhere(user, blocked, query),
      ...(after
        ? {
            OR: [
              { createdAt: { lt: new Date(after.at) } },
              { createdAt: new Date(after.at), id: { lt: after.id } },
            ],
          }
        : {}),
    };
    const rows = await this.db.application.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      include: {
        talent: {
          select: {
            id: true,
            displayName: true,
            profilePhotoMediaId: true,
            kycStatus: true,
            followersTotal: true,
            stageName: true,
            cityId: true,
            categoryCodes: true,
            primaryPlatform: true,
            socialAccounts: {
              select: { platform: true, engagementRate: true },
              orderBy: { followers: "desc" },
            },
          },
        },
        negotiations: {
          where: { status: "PENDING" },
          take: 1,
          select: { requestedPaise: true },
        },
      },
    });
    const [photos, matches] = await Promise.all([
      this.media.viewsByIds(
        rows
          .map((r) => r.talent.profilePhotoMediaId)
          .filter((id): id is string => Boolean(id)),
      ),
      this.matching.percents(
        toMatchListing(listing),
        rows.map((r) => r.talentId),
      ),
    ]);
    const page = toPage(
      rows,
      query.limit,
      (row) => ({
        ...this.baseDto(row),
        talent: {
          id: row.talent.id,
          displayName: row.talent.displayName,
          kycVerified: row.talent.kycStatus === "APPROVED",
          followersTotal: Number(row.talent.followersTotal),
          stageName: row.talent.stageName,
          cityId: row.talent.cityId,
          categoryCodes: row.talent.categoryCodes,
          engagementRate: engagementOf(row.talent),
          profilePhoto: row.talent.profilePhotoMediaId
            ? (photos.get(row.talent.profilePhotoMediaId) ?? null)
            : null,
        },
        hasAudition: row.auditionVideoId !== null,
        pendingNegotiationPaise: n(row.negotiations[0]?.requestedPaise ?? null),
        matchPercent: matches.get(row.talentId) ?? null,
      }),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
    const [counts, reviewed] = await Promise.all([
      this.counts(listingId),
      this.db.application.count({
        where: { listingId, reviewedAt: { not: null } },
      }),
    ]);
    return { ...page, counts, reviewed };
  }

  /** Applicants as CSV (plan perk). Never contains handles, links, phone or email. */
  async exportApplicants(user: AuthUser, listingId: string) {
    const listing = await this.listings.loadOwned(user, listingId);
    await this.entitlements.require(user.companyId as string, "exports");
    const blocked = await this.blocks.blockedPeersOfCompany(listing.companyId);
    const rows = await this.db.application.findMany({
      where: {
        listingId,
        talent: applicantTalentWhere(user, blocked, { limit: MAX_EXPORT_ROWS }),
      },
      orderBy: { createdAt: "desc" },
      take: MAX_EXPORT_ROWS,
      include: {
        role: { select: { title: true } },
        talent: {
          select: {
            displayName: true,
            stageName: true,
            kycStatus: true,
            followersTotal: true,
            cityId: true,
            categoryCodes: true,
            languageCodes: true,
            primaryPlatform: true,
            socialAccounts: {
              select: { platform: true, engagementRate: true },
              orderBy: { followers: "desc" },
            },
          },
        },
      },
    });
    const [matches, names] = await Promise.all([
      this.matching.percents(
        toMatchListing(listing),
        rows.map((r) => r.talentId),
      ),
      this.catalog.labelMaps(user.locale),
    ]);
    const rupees = (paise: bigint | null) =>
      paise === null ? "" : Number(paise) / 100;
    return {
      fileName: `applicants-${listing.slug}.csv`,
      csv: toCsv([
        [
          "Name",
          "Role",
          "Status",
          "Applied on",
          "Quote (INR)",
          "Agreed (INR)",
          "Match %",
          "City",
          "Categories",
          "Languages",
          "Followers",
          "Engagement %",
          "ID verified",
          "Audition",
        ],
        ...rows.map((row) => [
          row.talent.stageName || row.talent.displayName,
          row.role?.title ?? "",
          row.status,
          row.createdAt.toISOString().slice(0, 10),
          rupees(row.quotePaise),
          rupees(row.agreedPaise),
          matches.get(row.talentId) ?? "",
          names.city(row.talent.cityId),
          row.talent.categoryCodes.map(names.category).join(", "),
          row.talent.languageCodes.map(names.language).join(", "),
          Number(row.talent.followersTotal),
          engagementOf(row.talent) ?? "",
          row.talent.kycStatus === "APPROVED" ? "Yes" : "No",
          row.auditionVideoId ? "Yes" : "No",
        ]),
      ]),
    };
  }

  // ------------------------------------------------------------------ transitions

  private async transition(
    tx: Tx,
    application: Application,
    action: ApplicationAction,
    actorMemberId: string,
    data: Prisma.ApplicationUpdateManyMutationInput,
    note?: string,
  ): Promise<void> {
    const { from, to, actor } = APPLICATION_TRANSITIONS[action];
    const updated = await tx.application.updateMany({
      where: { id: application.id, status: { in: from } },
      data: { ...data, status: to },
    });
    if (updated.count !== 1)
      throw new DomainError("INVALID_TRANSITION", {
        from: application.status,
        action,
      });
    await tx.applicationEvent.create({
      data: {
        applicationId: application.id,
        fromStatus: application.status,
        toStatus: to,
        actorMemberId,
        actorKind: actor,
        note: note ?? null,
      },
    });
  }

  private async decideContext(user: AuthUser, applicationId: string) {
    const application = await this.loadForCompany(user, applicationId);
    const listing = await this.listings.load(application.listingId);
    const company = await this.company.byId(listing.companyId);
    const talentMemberId = await this.talent.memberIdFor(application.talentId);
    if (!company || !talentMemberId)
      throw new DomainError("APPLICATION_NOT_FOUND");
    return { application, listing, company, talentMemberId };
  }

  async shortlist(user: AuthUser, applicationId: string) {
    const { application, listing, company, talentMemberId } =
      await this.decideContext(user, applicationId);
    await runInTransaction(async (tx) => {
      await this.transition(tx, application, "shortlist", user.id, {
        shortlistedAt: new Date(),
      });
      await this.statusEvent(tx, application, "SHORTLISTED", [
        notify(
          talentMemberId,
          "application.shortlisted",
          { companyName: company.companyName, listingTitle: listing.title },
          DEEP_LINKS.application(application.id),
        ),
      ]);
    });
    return this.afterChange(user, application);
  }

  async decline(user: AuthUser, applicationId: string, reason?: string) {
    const { application, listing, talentMemberId } = await this.decideContext(
      user,
      applicationId,
    );
    await runInTransaction(async (tx) => {
      await this.transition(
        tx,
        application,
        "decline",
        user.id,
        { declinedAt: new Date(), declineReason: maskOptional(reason) ?? null },
        reason,
      );
      await this.statusEvent(tx, application, "DECLINED", [
        notify(
          talentMemberId,
          "application.declined",
          { listingTitle: listing.title },
          DEEP_LINKS.application(application.id),
        ),
      ]);
    });
    return this.afterChange(user, application);
  }

  /** KYC gate: paid work needs approved KYC; the talent is told what to do. */
  async select(user: AuthUser, applicationId: string) {
    const { application, listing, company, talentMemberId } =
      await this.decideContext(user, applicationId);
    const role = application.roleId
      ? listing.roles.find((r) => r.id === application.roleId)
      : null;
    const talent = await this.talent.byId(application.talentId);
    if (
      isPaidWork(listing.compensationType, role?.payPaise ?? null) &&
      talent?.kycStatus !== "APPROVED"
    ) {
      await runInTransaction(async (tx) => {
        await this.outbox.add(tx, {
          type: "application.kyc_required",
          aggregateType: "application",
          aggregateId: application.id,
          notify: [
            notify(
              talentMemberId,
              "application.kyc_required",
              { companyName: company.companyName, listingTitle: listing.title },
              DEEP_LINKS.profile(),
            ),
          ],
        });
      });
      throw new DomainError("KYC_REQUIRED");
    }
    await runInTransaction(async (tx) => {
      await this.transition(tx, application, "select", user.id, {
        selectedAt: new Date(),
      });
      await this.statusEvent(tx, application, "SELECTED", [
        notify(
          talentMemberId,
          "application.selected",
          { companyName: company.companyName, listingTitle: listing.title },
          DEEP_LINKS.application(application.id),
        ),
      ]);
    });
    return this.afterChange(user, application);
  }

  async complete(user: AuthUser, applicationId: string) {
    const application = await this.loadForCompany(user, applicationId);
    const updated = await this.db.application.updateMany({
      where: { id: applicationId, status: "SELECTED", completedAt: null },
      data: { completedAt: new Date() },
    });
    if (updated.count !== 1)
      throw new DomainError("INVALID_TRANSITION", {
        from: application.status,
        action: "complete",
      });
    return this.companyView(user, applicationId);
  }

  async withdraw(user: AuthUser, applicationId: string) {
    const application = await this.loadForTalent(user, applicationId);
    const listing = await this.listings.load(application.listingId);
    const company = await this.company.byId(listing.companyId);
    await runInTransaction(async (tx) => {
      await this.transition(tx, application, "withdraw", user.id, {
        withdrawnAt: new Date(),
      });
      await this.statusEvent(
        tx,
        application,
        "WITHDRAWN",
        company
          ? (await this.directory.activeMemberIds(listing.companyId, tx)).map(
              (memberId) =>
                notify(
                  memberId,
                  "application.withdrawn",
                  { listingTitle: listing.title },
                  DEEP_LINKS.application(application.id),
                ),
            )
          : [],
      );
    });
    await this.cache.del(countsKey(application.listingId));
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "APPLICATION", targetId: applicationId },
    );
    return this.talentView(user, applicationId);
  }

  private async statusEvent(
    tx: Tx,
    application: Application,
    status: ApplicationStatus,
    intents: ReturnType<typeof notify>[],
  ) {
    await this.outbox.add(tx, {
      type: "application.status_changed",
      aggregateType: "application",
      aggregateId: application.id,
      payload: {
        status,
        listingId: application.listingId,
        talentId: application.talentId,
        companyId: application.companyId,
      },
      notify: intents,
    });
  }

  private async afterChange(user: AuthUser, application: Application) {
    await this.cache.del(countsKey(application.listingId));
    this.realtime?.emitToRoom(
      companyRoom(application.companyId),
      "company.activity",
      { kind: "APPLICATION", targetId: application.id },
    );
    return this.companyView(user, application.id);
  }

  /** Queues declining every APPLIED/SHORTLISTED applicant (async job). */
  async declineRemaining(user: AuthUser, listingId: string) {
    await this.listings.loadOwned(user, listingId);
    await runInTransaction(async (tx) => {
      await this.outbox.add(tx, {
        type: "listing.decline_remaining",
        aggregateType: "listing",
        aggregateId: listingId,
        payload: { listingId, actorMemberId: user.id },
      });
    });
    return { queued: true };
  }

  /** Worker: declines remaining applicants in batches (idempotent). */
  async runDeclineRemaining(
    listingId: string,
    actorMemberId: string,
  ): Promise<number> {
    const listing = await this.listings.load(listingId);
    let total = 0;
    for (;;) {
      const batch = await this.db.application.findMany({
        where: { listingId, status: { in: ["APPLIED", "SHORTLISTED"] } },
        take: 200,
        include: { talent: { select: { memberId: true } } },
      });
      if (batch.length === 0) break;
      for (const application of batch) {
        await runInTransaction(async (tx) => {
          const updated = await tx.application.updateMany({
            where: {
              id: application.id,
              status: { in: ["APPLIED", "SHORTLISTED"] },
            },
            data: { status: "DECLINED", declinedAt: new Date() },
          });
          if (updated.count !== 1) return;
          await tx.applicationEvent.create({
            data: {
              applicationId: application.id,
              fromStatus: application.status,
              toStatus: "DECLINED",
              actorMemberId,
              actorKind: "COMPANY",
              note: "Declined in bulk",
            },
          });
          await this.statusEvent(tx, application, "DECLINED", [
            notify(
              application.talent.memberId,
              "application.declined",
              { listingTitle: listing.title },
              DEEP_LINKS.application(application.id),
            ),
          ]);
          total += 1;
        });
      }
    }
    await this.cache.del(countsKey(listingId));
    return total;
  }

  // ------------------------------------------------------------------ negotiation

  async requestNegotiation(
    user: AuthUser,
    applicationId: string,
    requestedPaise: number,
    reason?: string,
  ) {
    const application = await this.loadForTalent(user, applicationId);
    if (!["APPLIED", "SHORTLISTED"].includes(application.status))
      throw new DomainError("INVALID_TRANSITION");
    const listing = await this.listings.load(application.listingId);
    const company = await this.company.byId(listing.companyId);
    await runInTransaction(async (tx) => {
      await tx.negotiation.create({
        data: {
          applicationId,
          requestedPaise: BigInt(requestedPaise),
          reason: maskOptional(reason) ?? null,
        },
      });
      await this.outbox.add(tx, {
        type: "negotiation.requested",
        aggregateType: "application",
        aggregateId: applicationId,
        notify: company
          ? (await this.directory.activeMemberIds(listing.companyId, tx)).map(
              (memberId) =>
                notify(
                  memberId,
                  "negotiation.requested",
                  { listingTitle: listing.title },
                  DEEP_LINKS.application(applicationId),
                ),
            )
          : [],
      });
    });
    return this.talentView(user, applicationId);
  }

  async decideNegotiation(
    user: AuthUser,
    negotiationId: string,
    decision: "ACCEPTED" | "DECLINED",
  ) {
    const negotiation = await this.db.negotiation.findUnique({
      where: { id: negotiationId },
    });
    if (!negotiation) throw new DomainError("NEGOTIATION_NOT_FOUND");
    const application = await this.loadForCompany(
      user,
      negotiation.applicationId,
    ).catch(() => {
      throw new DomainError("NEGOTIATION_NOT_FOUND");
    });
    const listing = await this.listings.load(application.listingId);
    const company = await this.company.byId(listing.companyId);
    const talentMemberId = await this.talent.memberIdFor(application.talentId);
    await runInTransaction(async (tx) => {
      const updated = await tx.negotiation.updateMany({
        where: { id: negotiationId, status: "PENDING" },
        data: {
          status: decision,
          respondedBy: user.id,
          respondedAt: new Date(),
        },
      });
      if (updated.count !== 1) throw new DomainError("INVALID_TRANSITION");
      if (decision === "ACCEPTED") {
        await tx.application.update({
          where: { id: application.id },
          data: { agreedPaise: negotiation.requestedPaise },
        });
      }
      await this.outbox.add(tx, {
        type: "negotiation.decided",
        aggregateType: "application",
        aggregateId: application.id,
        payload: { status: decision },
        notify: talentMemberId
          ? [
              notify(
                talentMemberId,
                decision === "ACCEPTED"
                  ? "negotiation.accepted"
                  : "negotiation.declined",
                {
                  companyName: company?.companyName ?? "",
                  listingTitle: listing.title,
                },
                DEEP_LINKS.application(application.id),
              ),
            ]
          : [],
      });
    });
    return this.companyView(user, application.id);
  }

  // ------------------------------------------------------------------ audition

  /** Company view of the audition video; the first view notifies the talent. */
  async auditionForCompany(user: AuthUser, applicationId: string) {
    const application = await this.loadForCompany(user, applicationId);
    if (!application.auditionVideoId)
      throw new DomainError("NOT_FOUND", undefined, "No audition video");
    const audition = await this.db.auditionVideo.findUniqueOrThrow({
      where: { id: application.auditionVideoId },
    });
    const views = await this.media.viewsByIds([audition.mediaId]);
    const first = await this.db.auditionVideo.updateMany({
      where: { id: audition.id, firstViewedAt: null },
      data: {
        status: "VIEWED",
        firstViewedAt: new Date(),
        firstViewedBy: user.id,
      },
    });
    if (first.count === 1) {
      const listing = await this.listings.load(application.listingId);
      const company = await this.company.byId(listing.companyId);
      const talentMemberId = await this.talent.memberIdFor(
        application.talentId,
      );
      await runInTransaction(async (tx) => {
        await this.outbox.add(tx, {
          type: "audition.viewed",
          aggregateType: "application",
          aggregateId: application.id,
          notify: talentMemberId
            ? [
                notify(
                  talentMemberId,
                  "audition.viewed",
                  {
                    companyName: company?.companyName ?? "",
                    listingTitle: listing.title,
                  },
                  DEEP_LINKS.application(application.id),
                ),
              ]
            : [],
        });
      });
    }
    return {
      auditionId: audition.id,
      status: first.count === 1 ? "VIEWED" : audition.status,
      media: views.get(audition.mediaId) ?? null,
    };
  }

  // ------------------------------------------------------------------ internal API

  async myApplicationFor(talentId: string, listingId: string) {
    const rows = await this.db.application.findMany({
      where: { talentId, listingId },
      select: { id: true, roleId: true, status: true, createdAt: true },
    });
    return rows;
  }

  async findForPair(listingId: string, talentId: string) {
    return this.db.application.findFirst({
      where: { listingId, talentId },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true },
    });
  }

  /** New applicants per listing in a window (hourly company digest). */
  async newApplicantCounts(since: Date, until: Date) {
    return this.db.application.groupBy({
      by: ["listingId", "companyId"],
      where: { createdAt: { gte: since, lt: until } },
      _count: { _all: true },
    });
  }
}
