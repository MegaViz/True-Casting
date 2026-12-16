/**
 * Brand Collabs and Casting Calls: drafts with optimistic locking, roles,
 * submit-time validation, the review workflow (admin approve/reject/remove),
 * close/complete, featured placement and the public share view. The only
 * module that writes listings, listing_roles and listing_media.
 */
import crypto from "node:crypto";
import { Injectable, Optional } from "@nestjs/common";
import type {
  Listing,
  ListingRole,
  ListingStatus,
  Prisma,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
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
import { maskContacts, maskOptional } from "../../core/text/contact-masker";
import { staffWithPermission } from "../admin/staff-directory";
import { CatalogService } from "../catalog/catalog.service";
import {
  CompanyService,
  type CompanySummary,
} from "../company/company.service";
import { CompanyDirectoryService } from "../company/company-directory.service";
import { MediaService, type MediaView } from "../media/media.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import type {
  AdminListingsQuery,
  MineQuery,
  PatchListingDto,
  PutRolesDto,
} from "./dto/listings.dto";
import {
  EDITABLE_STATUSES,
  LISTING_TRANSITIONS,
  type ListingAction,
  patchProblems,
  submitProblems,
} from "./listings.rules";

export type ListingWithRelations = Listing & {
  roles: ListingRole[];
  media: { mediaId: string; sort: number }[];
};

export const listingCacheKey = (id: string) => `listing:${id}`;
const n = (value: bigint | null) => (value === null ? null : Number(value));
const date = (value: string | null | undefined) =>
  value
    ? new Date(`${value}T00:00:00.000Z`)
    : value === null
      ? null
      : undefined;
const big = (value: number | null | undefined) =>
  value === undefined ? undefined : value === null ? null : BigInt(value);

const slugify = (title: string) =>
  title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 100);

export function roleDto(role: ListingRole) {
  return {
    id: role.id,
    title: role.title,
    gender: role.gender,
    ageMin: role.ageMin,
    ageMax: role.ageMax,
    isChildRole: role.isChildRole,
    description: role.description,
    payPaise: n(role.payPaise),
    payUnit: role.payUnit,
    openings: role.openings,
    auditionRequired: role.auditionRequired,
    auditionInstructions: role.auditionInstructions,
  };
}

const roleData = (role: PutRolesDto["roles"][number], sort: number) => ({
  sort,
  title: maskContacts(role.title).text,
  gender: role.gender ?? null,
  ageMin: role.ageMin ?? null,
  ageMax: role.ageMax ?? null,
  isChildRole: role.isChildRole,
  description: maskOptional(role.description) ?? null,
  payPaise: role.payPaise == null ? null : BigInt(role.payPaise),
  payUnit: role.payUnit ?? null,
  openings: role.openings,
  auditionRequired: role.auditionRequired,
  auditionInstructions: maskOptional(role.auditionInstructions) ?? null,
});

@Injectable()
export class ListingsService {
  constructor(
    private readonly db: PrismaService,
    private readonly catalog: CatalogService,
    private readonly company: CompanyService,
    private readonly directory: CompanyDirectoryService,
    private readonly media: MediaService,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditWriter,
    private readonly cache: CacheService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  private include = {
    roles: { orderBy: { sort: "asc" as const } },
    media: { orderBy: { sort: "asc" as const } },
  };

  async load(
    listingId: string,
    client: Tx | PrismaService = this.db,
  ): Promise<ListingWithRelations> {
    const listing = await client.listing.findUnique({
      where: { id: listingId },
      include: this.include,
    });
    if (!listing) throw new DomainError("LISTING_NOT_FOUND");
    return listing;
  }

  /** Owner check that never reveals other companies' listings (404). */
  async loadOwned(
    user: AuthUser,
    listingId: string,
    client: Tx | PrismaService = this.db,
  ): Promise<ListingWithRelations> {
    const listing = await this.load(listingId, client);
    if (listing.companyId !== user.companyId)
      throw new DomainError("LISTING_NOT_FOUND");
    return listing;
  }

  /** Viewer-independent DTO (cached); owner/staff-only fields added by callers. */
  async dto(listing: ListingWithRelations) {
    const [dto] = await this.dtos([listing]);
    return dto as NonNullable<typeof dto>;
  }

  /** Batched `dto`: one company-summary batch and one media query for all listings. */
  async dtos(listings: ListingWithRelations[]) {
    const [companies, refs] = await Promise.all([
      this.company.summaries(listings.map((l) => l.companyId)),
      this.media.viewsByIds(
        listings.flatMap((l) => l.media.map((m) => m.mediaId)),
      ),
    ]);
    return listings.map((listing) =>
      this.buildDto(listing, companies.get(listing.companyId) ?? null, refs),
    );
  }

  private buildDto(
    listing: ListingWithRelations,
    company: CompanySummary | null,
    refs: Map<string, MediaView>,
  ) {
    return {
      id: listing.id,
      type: listing.type,
      status: listing.status,
      slug: listing.slug,
      title: listing.title,
      description: listing.description,
      categoryCodes: listing.categoryCodes,
      languageCodes: listing.languageCodes,
      cityIds: listing.cityIds,
      isRemote: listing.isRemote,
      platforms: listing.platforms,
      compensation: {
        type: listing.compensationType,
        budgetMinPaise: n(listing.budgetMinPaise),
        budgetMaxPaise: n(listing.budgetMaxPaise),
        barterDetails: listing.barterDetails,
        barterValuePaise: n(listing.barterValuePaise),
        affiliateTerms: listing.affiliateTerms,
        reimbursementCapPaise: n(listing.reimbursementCapPaise),
        currency: "INR",
      },
      deliverables: listing.deliverables,
      requirements: {
        genderPref: listing.genderPref,
        ageMin: listing.ageMin,
        ageMax: listing.ageMax,
        followerMin: n(listing.followerMin),
        followerMax: n(listing.followerMax),
        nicheCodes: listing.nicheCodes,
      },
      applyBy: listing.applyBy,
      acceptingApplications:
        listing.status === "LIVE" && listing.acceptingApplications,
      shoot: {
        start: listing.shootStart,
        end: listing.shootEnd,
        location: listing.locationText,
      },
      disclosures: {
        adDisclosureRequired: listing.type === "COLLAB",
        sceneCodes: listing.sceneDisclosureCodes,
        contentDisclosure: listing.contentDisclosure,
        adText: listing.adDisclosureText,
      },
      projectType: listing.projectType,
      hasChildRoles: listing.hasChildRoles,
      roles: listing.roles.map(roleDto),
      referenceMedia: listing.media
        .map((m) => refs.get(m.mediaId))
        .filter(Boolean),
      featured: {
        isFeatured:
          listing.isFeatured &&
          (listing.featuredUntil?.getTime() ?? 0) > Date.now(),
        until: listing.featuredUntil,
      },
      boosted: {
        isBoosted: (listing.boostedUntil?.getTime() ?? 0) > Date.now(),
        until: listing.boostedUntil,
      },
      company,
      publishedAt: listing.publishedAt,
      closedAt: listing.closedAt,
      createdAt: listing.createdAt,
      updatedAt: listing.updatedAt,
      version: listing.version,
    };
  }

  /** Id, title and type for many listings in one query (chat rows, notifications). */
  async briefsByIds(listingIds: string[]) {
    const rows = await this.db.listing.findMany({
      where: { id: { in: [...new Set(listingIds)] } },
      select: { id: true, title: true, type: true },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  /**
   * Cached DTOs for many listings: one MGET, then one listing query, one
   * company batch and one media query for the misses, then one pipelined SET.
   * Missing ids are absent from the map.
   */
  async cachedDtos(listingIds: string[]) {
    type Dto = Awaited<ReturnType<ListingsService["dto"]>>;
    const ids = [...new Set(listingIds)];
    const cached = await this.cache.getMany<Dto>(ids.map(listingCacheKey));
    const result = new Map<string, Dto>();
    const misses: string[] = [];
    ids.forEach((id, index) => {
      const hit = cached[index];
      if (hit) result.set(id, hit);
      else misses.push(id);
    });
    if (misses.length === 0) return result;
    const rows = await this.db.listing.findMany({
      where: { id: { in: misses } },
      include: this.include,
    });
    const fresh = await this.dtos(rows);
    for (const dto of fresh) result.set(dto.id, dto);
    await this.cache.setMany(
      fresh.map((dto) => ({ key: listingCacheKey(dto.id), value: dto })),
      120,
    );
    return result;
  }

  async cachedDto(listingId: string) {
    return this.cache.getOrSet(listingCacheKey(listingId), 120, async () =>
      this.dto(await this.load(listingId)),
    );
  }

  async ownerDto(listing: ListingWithRelations) {
    const viewSum = await this.db.listingViewDay.aggregate({
      where: { listingId: listing.id },
      _sum: { views: true },
    });
    return {
      ...(await this.dto(listing)),
      rejectReason: listing.rejectReason,
      submittedAt: listing.submittedAt,
      previouslyPublished: listing.publishedAt !== null,
      promotionChoice: listing.promotionChoice,
      views: viewSum._sum.views ?? 0,
    };
  }

  private async invalidate(listingId: string): Promise<void> {
    await this.cache.del(listingCacheKey(listingId));
  }

  // ------------------------------------------------------------------ company workflow

  async create(user: AuthUser, type: "COLLAB" | "CASTING") {
    if (type === "CASTING" && !user.companyVerified)
      throw new DomainError("COMPANY_NOT_VERIFIED");
    const listing = await this.db.listing.create({
      data: {
        companyId: user.companyId as string,
        type,
        slug: `draft-${crypto.randomBytes(9).toString("base64url").toLowerCase()}`,
        adDisclosureRequired: type === "COLLAB",
      },
      include: this.include,
    });
    return this.ownerDto(listing);
  }

  private async validateCodes(
    input: PatchListingDto,
    user: AuthUser,
    current: Listing,
  ): Promise<void> {
    if (
      user.companyRole === "MEMBER" &&
      input.promotionCode !== undefined &&
      input.promotionCode !== current.promotionChoice
    )
      throw new DomainError("COMPANY_OWNER_REQUIRED");
    const codes = await this.catalog.codeSets();
    if (input.promotionCode) {
      const product = await this.db.promotionProduct.findFirst({
        where: { code: input.promotionCode, active: true },
      });
      if (!product) throw new DomainError("ITEM_NOT_FOUND");
    }
    if (input.categoryCodes) {
      const allowed = new Set([...codes.talentCategories.keys()]);
      this.catalog.assertCodes("categoryCodes", input.categoryCodes, allowed);
    }
    if (input.languageCodes)
      this.catalog.assertCodes(
        "languageCodes",
        input.languageCodes,
        codes.languages,
      );
    if (input.cityIds)
      this.catalog.assertCodes("cityIds", input.cityIds, codes.cities);
    if (input.nicheCodes)
      this.catalog.assertCodes("nicheCodes", input.nicheCodes, codes.niches);
    if (input.sceneDisclosureCodes)
      this.catalog.assertCodes(
        "sceneDisclosureCodes",
        input.sceneDisclosureCodes,
        codes.sceneComfort,
      );
  }

  /** Step save. `version` must match (409 VERSION_CONFLICT otherwise). */
  async patch(user: AuthUser, listingId: string, input: PatchListingDto) {
    const current = await this.loadOwned(user, listingId);
    await this.validateCodes(input, user, current);
    if (!EDITABLE_STATUSES.includes(current.status))
      throw new DomainError("LISTING_NOT_EDITABLE", { status: current.status });
    const problems = patchProblems(current, input);
    if (Object.keys(problems).length > 0)
      throw new DomainError("VALIDATION_ERROR", problems);
    if (input.referenceMediaIds)
      await this.media.assertUsable(
        await this.directory.activeMemberIds(current.companyId),
        input.referenceMediaIds,
        ["LISTING_REF"],
      );

    const data: Prisma.ListingUncheckedUpdateManyInput = {
      title:
        input.title === undefined ? undefined : maskContacts(input.title).text,
      description:
        input.description === undefined
          ? undefined
          : maskContacts(input.description).text,
      categoryCodes: input.categoryCodes
        ? [...new Set(input.categoryCodes)]
        : undefined,
      languageCodes: input.languageCodes
        ? [...new Set(input.languageCodes)]
        : undefined,
      cityIds: input.cityIds ? [...new Set(input.cityIds)] : undefined,
      isRemote: input.isRemote,
      platforms: input.platforms ? [...new Set(input.platforms)] : undefined,
      compensationType: input.compensationType,
      budgetMinPaise: big(input.budgetMinPaise),
      budgetMaxPaise: big(input.budgetMaxPaise),
      barterDetails:
        input.barterDetails === undefined
          ? undefined
          : maskOptional(input.barterDetails),
      barterValuePaise: big(input.barterValuePaise),
      affiliateTerms:
        input.affiliateTerms === undefined
          ? undefined
          : maskOptional(input.affiliateTerms),
      reimbursementCapPaise: big(input.reimbursementCapPaise),
      deliverables: input.deliverables as Prisma.InputJsonValue | undefined,
      genderPref: input.genderPref,
      ageMin: input.ageMin,
      ageMax: input.ageMax,
      followerMin: big(input.followerMin),
      followerMax: big(input.followerMax),
      projectType: input.projectType,
      adDisclosureText:
        input.adDisclosureText === undefined
          ? undefined
          : maskOptional(input.adDisclosureText),
      nicheCodes: input.nicheCodes,
      applyBy: date(input.applyBy),
      shootStart: date(input.shootStart),
      shootEnd: date(input.shootEnd),
      locationText:
        input.locationText === undefined
          ? undefined
          : maskOptional(input.locationText),
      sceneDisclosureCodes: input.sceneDisclosureCodes,
      sceneDisclosureConfirmed: input.sceneDisclosureConfirmed,
      contentDisclosure:
        input.contentDisclosure === undefined
          ? undefined
          : maskOptional(input.contentDisclosure),
      promotionChoice: input.promotionCode,
      version: { increment: 1 },
    };

    const listing = await runInTransaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: {
          id: listingId,
          version: input.version,
          status: { in: EDITABLE_STATUSES },
        },
        data,
      });
      if (updated.count !== 1) throw new DomainError("VERSION_CONFLICT");
      if (input.referenceMediaIds) {
        await tx.listingMedia.deleteMany({ where: { listingId } });
        await tx.listingMedia.createMany({
          data: input.referenceMediaIds.map((mediaId, sort) => ({
            listingId,
            mediaId,
            sort,
          })),
        });
      }
      return this.load(listingId, tx);
    });
    await this.invalidate(listingId);
    return this.ownerDto(listing);
  }

  async putRoles(user: AuthUser, listingId: string, input: PutRolesDto) {
    const current = await this.loadOwned(user, listingId);
    if (current.type !== "CASTING")
      throw new DomainError("VALIDATION_ERROR", {
        roles: "Only casting calls have roles",
      });
    if (!EDITABLE_STATUSES.includes(current.status))
      throw new DomainError("LISTING_NOT_EDITABLE", { status: current.status });
    const listing = await runInTransaction(async (tx) => {
      const updated = await tx.listing.updateMany({
        where: {
          id: listingId,
          version: input.version,
          status: { in: EDITABLE_STATUSES },
        },
        data: {
          version: { increment: 1 },
          hasChildRoles: input.roles.some((r) => r.isChildRole),
        },
      });
      if (updated.count !== 1) throw new DomainError("VERSION_CONFLICT");
      await this.saveRoles(tx, listingId, input.roles);
      return this.load(listingId, tx);
    });
    await this.invalidate(listingId);
    return this.ownerDto(listing);
  }

  /**
   * Upserts roles by id. Applications cascade when a role is deleted, so a
   * role that has any cannot be removed, nor switch between adult and child.
   */
  private async saveRoles(
    tx: Tx,
    listingId: string,
    roles: PutRolesDto["roles"],
  ): Promise<void> {
    // The lock makes a concurrent application wait, so the count stays true.
    await tx.$queryRaw`SELECT 1 FROM listing_roles WHERE listing_id = ${listingId}::uuid FOR UPDATE`;
    const current = new Map(
      (
        await tx.listingRole.findMany({
          where: { listingId },
          include: { _count: { select: { applications: true } } },
        })
      ).map((role) => [role.id, role]),
    );
    const kept = new Set<string>();
    for (const [sort, role] of roles.entries()) {
      const data = roleData(role, sort);
      if (!role.id) {
        await tx.listingRole.create({ data: { listingId, ...data } });
        continue;
      }
      const existing = current.get(role.id);
      if (!existing || kept.has(role.id))
        throw new DomainError("VALIDATION_ERROR", {
          [`roles.${sort}.id`]: "Unknown role",
        });
      if (
        existing._count.applications > 0 &&
        existing.isChildRole !== role.isChildRole
      )
        throw new DomainError("ROLE_HAS_APPLICANTS", { roleId: role.id });
      kept.add(role.id);
      await tx.listingRole.update({ where: { id: role.id }, data });
    }
    const removed = [...current.values()].filter((r) => !kept.has(r.id));
    const occupied = removed.find((r) => r._count.applications > 0);
    if (occupied)
      throw new DomainError("ROLE_HAS_APPLICANTS", { roleId: occupied.id });
    await tx.listingRole.deleteMany({
      where: { id: { in: removed.map((r) => r.id) } },
    });
  }

  /** Deletes a DRAFT listing owned by the company when it has no applications. */
  async deleteDraft(user: AuthUser, listingId: string): Promise<void> {
    const listing = await this.loadOwned(user, listingId);
    if (listing.status !== "DRAFT") {
      throw new DomainError("INVALID_TRANSITION", {
        from: listing.status,
        action: "delete",
      });
    }
    const applications = await this.db.application.count({
      where: { listingId },
    });
    if (applications > 0) {
      throw new DomainError("INVALID_TRANSITION", {
        from: listing.status,
        action: "delete",
      });
    }
    await runInTransaction(async (tx) => {
      await tx.listing.deleteMany({
        where: { id: listingId, status: "DRAFT" },
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
  }

  /** Takes a live post offline for editing; applicants and chats stay. */
  async revise(user: AuthUser, listingId: string) {
    const listing = await this.loadOwned(user, listingId);
    await runInTransaction((tx) =>
      this.transition(tx, listing, "revise", { acceptingApplications: false }),
    );
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.ownerDto(await this.load(listingId));
  }

  async preview(user: AuthUser, listingId: string) {
    const listing = await this.loadOwned(user, listingId);
    return {
      ...(await this.ownerDto(listing)),
      problems: submitProblems(listing),
    };
  }

  /** Conditional status change through the transition table. */
  private async transition(
    tx: Tx,
    listing: Listing,
    action: ListingAction,
    data: Prisma.ListingUpdateManyMutationInput = {},
  ) {
    const { from, to } = LISTING_TRANSITIONS[action];
    const updated = await tx.listing.updateMany({
      where: { id: listing.id, status: { in: from } },
      data: { ...data, status: to, version: { increment: 1 } },
    });
    if (updated.count !== 1)
      throw new DomainError("INVALID_TRANSITION", {
        from: listing.status,
        action,
      });
    return to;
  }

  async submit(user: AuthUser, listingId: string) {
    const listing = await this.loadOwned(user, listingId);
    // Drafts are allowed while verification is pending; publishing is not.
    if (!user.companyVerified) throw new DomainError("COMPANY_NOT_VERIFIED");
    const company = await this.company.byId(listing.companyId);
    const problems = submitProblems(listing);
    if (Object.keys(problems).length > 0)
      throw new DomainError("LISTING_INCOMPLETE", problems);
    await runInTransaction(async (tx) => {
      await this.transition(tx, listing, "submit", {
        submittedAt: new Date(),
        submittedByMemberId: user.id,
        rejectReason: null,
      });
      await this.outbox.add(tx, {
        type: "listing.submitted",
        aggregateType: "listing",
        aggregateId: listingId,
        notify: (await staffWithPermission(tx, "listings.moderate")).map(
          (memberId) =>
            notify(
              memberId,
              "admin.listing_submitted",
              {
                listingTitle: listing.title,
                companyName: company?.companyName ?? "",
              },
              DEEP_LINKS.admin("listings", listingId),
            ),
        ),
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.ownerDto(await this.load(listingId));
  }

  async close(user: AuthUser, listingId: string) {
    const listing = await this.loadOwned(user, listingId);
    await runInTransaction(async (tx) => {
      await this.transition(tx, listing, "close", {
        closedAt: new Date(),
        acceptingApplications: false,
      });
      await this.outbox.add(tx, {
        type: "listing.closed",
        aggregateType: "listing",
        aggregateId: listingId,
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.ownerDto(await this.load(listingId));
  }

  async complete(user: AuthUser, listingId: string) {
    const listing = await this.loadOwned(user, listingId);
    await runInTransaction(async (tx) => {
      await this.transition(tx, listing, "complete", {
        closedAt: listing.closedAt ?? new Date(),
        acceptingApplications: false,
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.ownerDto(await this.load(listingId));
  }

  async mine(user: AuthUser, query: MineQuery) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db.listing.findMany({
      where: {
        companyId: user.companyId as string,
        ...(query.status ? { status: query.status } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(after
          ? {
              OR: [
                { updatedAt: { lt: new Date(after.at) } },
                { updatedAt: new Date(after.at), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      include: { _count: { select: { applications: true } } },
    });
    // "New" = applied and not yet opened by the company (the opposite of reviewed).
    const pageIds = rows.slice(0, query.limit).map((r) => r.id);
    const [fresh, statusCounts] = await Promise.all([
      this.db.application.groupBy({
        by: ["listingId"],
        where: {
          listingId: { in: pageIds },
          status: "APPLIED",
          reviewedAt: null,
        },
        _count: { _all: true },
      }),
      this.db.application.groupBy({
        by: ["listingId", "status"],
        where: {
          listingId: { in: pageIds },
          status: { in: ["SHORTLISTED", "SELECTED"] },
        },
        _count: { _all: true },
      }),
    ]);
    const freshBy = new Map(fresh.map((f) => [f.listingId, f._count._all]));
    const shortlistedBy = new Map<string, number>();
    const selectedBy = new Map<string, number>();
    for (const s of statusCounts) {
      if (s.status === "SHORTLISTED")
        shortlistedBy.set(s.listingId, s._count._all);
      if (s.status === "SELECTED") selectedBy.set(s.listingId, s._count._all);
    }
    return toPage(
      rows,
      query.limit,
      (row) => ({
        id: row.id,
        type: row.type,
        status: row.status,
        title: row.title,
        categoryCodes: row.categoryCodes,
        cityIds: row.cityIds,
        isRemote: row.isRemote,
        compensationType: row.compensationType,
        budgetMinPaise: n(row.budgetMinPaise),
        budgetMaxPaise: n(row.budgetMaxPaise),
        barterValuePaise: n(row.barterValuePaise),
        reimbursementCapPaise: n(row.reimbursementCapPaise),
        applyBy: row.applyBy,
        applicationsCount: row._count.applications,
        newApplicantsCount: freshBy.get(row.id) ?? 0,
        shortlistedCount: shortlistedBy.get(row.id) ?? 0,
        selectedCount: selectedBy.get(row.id) ?? 0,
        publishedAt: row.publishedAt,
        rejectReason: row.rejectReason,
        previouslyPublished: row.publishedAt !== null,
        updatedAt: row.updatedAt,
        version: row.version,
      }),
      (row) => ({ at: row.updatedAt.toISOString(), id: row.id }),
    );
  }

  // ------------------------------------------------------------------ public

  async publicShareIndex(query: {
    after?: string;
    type?: "COLLAB" | "CASTING";
    limit: number;
  }) {
    const rows = await this.db.listing.findMany({
      where: {
        status: "LIVE",
        type: query.type,
        slug: query.after ? { gt: query.after } : undefined,
      },
      select: { slug: true, title: true, type: true, updatedAt: true },
      orderBy: { slug: "asc" },
      take: query.limit + 1,
    });
    const items = rows.slice(0, query.limit);
    return {
      items,
      nextCursor: rows.length > query.limit ? items.at(-1)?.slug : null,
    };
  }

  async publicBySlug(slug: string) {
    const listing = await this.db.listing.findUnique({
      where: { slug },
      include: this.include,
    });
    if (!listing || listing.status !== "LIVE")
      throw new DomainError("LISTING_NOT_FOUND");
    const company = await this.company.summary(listing.companyId);
    return {
      /** Lets the mobile app open the full detail from a /l/<slug> app link. */
      id: listing.id,
      slug: listing.slug,
      type: listing.type,
      title: listing.title,
      description: listing.description.slice(0, 500),
      categoryCodes: listing.categoryCodes,
      languageCodes: listing.languageCodes,
      cityIds: listing.cityIds,
      isRemote: listing.isRemote,
      compensationType: listing.compensationType,
      applyBy: listing.applyBy,
      roles: listing.roles.map((role) => ({
        title: role.title,
        gender: role.gender,
        ageMin: role.ageMin,
        ageMax: role.ageMax,
      })),
      company: {
        handle: company.handle,
        name: company.name,
        verified: company.verified,
        logoUrl: company.logoUrl,
      },
      publishedAt: listing.publishedAt,
    };
  }

  // ------------------------------------------------------------------ admin

  async adminList(query: AdminListingsQuery) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const sortField =
      query.status === "UNDER_REVIEW" ? "submittedAt" : "updatedAt";
    const ascending = query.status === "UNDER_REVIEW";
    const rows = await this.db.listing.findMany({
      where: {
        status: query.status,
        ...(query.type ? { type: query.type } : {}),
        ...(after
          ? {
              OR: [
                {
                  [sortField]: ascending
                    ? { gt: new Date(after.at) }
                    : { lt: new Date(after.at) },
                },
                {
                  [sortField]: new Date(after.at),
                  id: ascending ? { gt: after.id } : { lt: after.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [
        { [sortField]: ascending ? "asc" : "desc" },
        { id: ascending ? "asc" : "desc" },
      ],
      take: query.limit + 1,
      include: {
        company: { select: { companyName: true, verificationStatus: true } },
      },
    });
    return toPage(
      rows,
      query.limit,
      (row) => ({
        id: row.id,
        type: row.type,
        status: row.status,
        title: row.title,
        companyId: row.companyId,
        companyName: row.company.companyName,
        companyVerified: row.company.verificationStatus === "VERIFIED",
        submittedAt: row.submittedAt,
        hasChildRoles: row.hasChildRoles,
        previouslyPublished: row.publishedAt !== null,
        updatedAt: row.updatedAt,
      }),
      (row) => ({
        at: (
          (sortField === "submittedAt" ? row.submittedAt : row.updatedAt) ??
          row.updatedAt
        ).toISOString(),
        id: row.id,
      }),
    );
  }

  async adminDetail(listingId: string) {
    return this.ownerDto(await this.load(listingId));
  }

  async approve(actor: AuditActor & { user: AuthUser }, listingId: string) {
    const listing = await this.load(listingId);
    // A re-approved edit keeps its link and publish date, and talent are not told twice.
    const republish = listing.publishedAt !== null;
    const slug = republish
      ? listing.slug
      : `${slugify(listing.title) || "listing"}-${crypto.randomBytes(4).toString("hex")}`;
    await runInTransaction(async (tx) => {
      await this.transition(tx, listing, "approve", {
        publishedAt: listing.publishedAt ?? new Date(),
        slug,
        acceptingApplications: true,
        rejectReason: null,
      });
      await this.audit.write(tx, actor, {
        action: "listing.approve",
        entityType: "listing",
        entityId: listingId,
        before: { status: listing.status },
        after: { status: "LIVE" },
      });
      await this.outbox.add(tx, {
        type: republish ? "listing.decided" : "listing.published",
        aggregateType: "listing",
        aggregateId: listingId,
        payload: { listingId },
        notify: (
          await this.directory.activeMemberIds(listing.companyId, tx)
        ).map((memberId) =>
          notify(
            memberId,
            "listing.approved",
            { listingTitle: listing.title },
            DEEP_LINKS.listing(listingId),
          ),
        ),
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.adminDetail(listingId);
  }

  async reject(
    actor: AuditActor & { user: AuthUser },
    listingId: string,
    reason: string,
  ) {
    return this.moderate(actor, listingId, "reject", reason);
  }

  async remove(
    actor: AuditActor & { user: AuthUser },
    listingId: string,
    reason: string,
  ) {
    return this.moderate(actor, listingId, "remove", reason);
  }

  private async moderate(
    actor: AuditActor & { user: AuthUser },
    listingId: string,
    action: "reject" | "remove",
    reason: string,
  ) {
    const listing = await this.load(listingId);
    await runInTransaction(async (tx) => {
      const to: ListingStatus = await this.transition(tx, listing, action, {
        ...(action === "reject"
          ? { rejectReason: reason }
          : { closedAt: new Date(), acceptingApplications: false }),
      });
      await this.audit.write(tx, actor, {
        action: `listing.${action}`,
        entityType: "listing",
        entityId: listingId,
        before: { status: listing.status },
        after: { status: to },
        reason,
      });
      await this.outbox.add(tx, {
        type: action === "reject" ? "listing.decided" : "listing.removed",
        aggregateType: "listing",
        aggregateId: listingId,
        payload: { status: to },
        notify: (
          await this.directory.activeMemberIds(listing.companyId, tx)
        ).map((memberId) =>
          notify(
            memberId,
            action === "reject" ? "listing.rejected" : "listing.removed",
            { listingTitle: listing.title, reason },
            DEEP_LINKS.listing(listingId),
          ),
        ),
      });
    });
    await this.invalidate(listingId);
    this.realtime?.emitToRoom(
      companyRoom(listing.companyId),
      "company.activity",
      { kind: "LISTING", targetId: listingId },
    );
    return this.adminDetail(listingId);
  }

  /**
   * Featured or boosted placement; extends from the later of now and the
   * current end. A paid promotion is applied even if the post is being edited.
   */
  async setPromotion(
    tx: Tx,
    listingId: string,
    kind: "FEATURED" | "BOOST",
    days: number,
    options: { requireLive: boolean },
  ): Promise<Date> {
    const listing = await tx.listing.findUnique({
      where: { id: listingId },
      select: { featuredUntil: true, boostedUntil: true, status: true },
    });
    if (!listing) throw new DomainError("LISTING_NOT_FOUND");
    if (options.requireLive && listing.status !== "LIVE")
      throw new DomainError("LISTING_NOT_LIVE");
    const current =
      kind === "FEATURED" ? listing.featuredUntil : listing.boostedUntil;
    const base = Math.max(Date.now(), current?.getTime() ?? 0);
    const until = new Date(base + days * 86_400_000);
    await tx.listing.update({
      where: { id: listingId },
      data: {
        ...(kind === "FEATURED"
          ? { isFeatured: true, featuredUntil: until }
          : { boostedUntil: until }),
        promotionChoice: null,
      },
    });
    await this.invalidate(listingId);
    return until;
  }

  async adminFeature(
    actor: AuditActor & { user: AuthUser },
    listingId: string,
    days: number,
    reason?: string,
  ) {
    const until = await runInTransaction(async (tx) => {
      const end = await this.setPromotion(tx, listingId, "FEATURED", days, {
        requireLive: true,
      });
      await this.audit.write(tx, actor, {
        action: "listing.feature_comp",
        entityType: "listing",
        entityId: listingId,
        after: { featuredUntil: end, days },
        reason: reason ?? null,
      });
      await this.outbox.add(tx, {
        type: "listing.featured",
        aggregateType: "listing",
        aggregateId: listingId,
        payload: { days },
      });
      return end;
    });
    return { listingId, featuredUntil: until };
  }

  // ------------------------------------------------------------------ schedules

  /** Stops accepting applications after `apply_by` (the listing stays LIVE). */
  async stopPastApplyBy(): Promise<number> {
    const today = new Date(
      new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10),
    );
    const rows = await this.db.listing.findMany({
      where: {
        status: "LIVE",
        acceptingApplications: true,
        applyBy: { lt: today },
      },
      select: { id: true },
      take: 1000,
    });
    if (rows.length === 0) return 0;
    await this.db.listing.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { acceptingApplications: false },
    });
    await this.cache.del(...rows.map((r) => listingCacheKey(r.id)));
    return rows.length;
  }

  async expireFeatured(): Promise<number> {
    const now = new Date();
    const rows = await this.db.listing.findMany({
      where: {
        OR: [
          { isFeatured: true, featuredUntil: { lt: now } },
          { boostedUntil: { lt: now } },
        ],
      },
      select: { id: true },
      take: 1000,
    });
    if (rows.length === 0) return 0;
    const ids = { in: rows.map((r) => r.id) };
    await this.db.listing.updateMany({
      where: { id: ids, featuredUntil: { lt: now } },
      data: { isFeatured: false },
    });
    await this.db.listing.updateMany({
      where: { id: ids, boostedUntil: { lt: now } },
      data: { boostedUntil: null },
    });
    await this.cache.del(...rows.map((r) => listingCacheKey(r.id)));
    return rows.length;
  }
}
