/**
 * Talent feeds and the listing detail page. Composes listings (ranking and
 * DTOs), the talent's own profile (ranking inputs), blocks and the viewer's
 * applications (`myApplication`).
 */
import { Injectable } from "@nestjs/common";
import { type AuthUser, isStaff } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { DomainError } from "../../core/errors/domain-error";
import { label } from "../../core/i18n/i18n.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import {
  ApplicationsService,
  DISCLOSURE_CODES,
} from "../applications/applications.service";
import { BlocksService } from "../blocks/blocks.service";
import { CatalogService } from "../catalog/catalog.service";
import { CompanyService } from "../company/company.service";
import type { FeedQuery } from "../listings/dto/listings.dto";
import { ListingViewsService } from "../listings/listing-views.service";
import { ListingsService } from "../listings/listings.service";
import { ListingsFeedService } from "../listings/listings-feed.service";
import { matchPercent } from "../matching/match";
import { MatchingService } from "../matching/matching.service";
import { TalentService } from "../talent/talent.service";

export type SavedQuery = { cursor?: string; limit: number };

@Injectable()
export class FeedService {
  constructor(
    private readonly db: PrismaService,
    private readonly feed: ListingsFeedService,
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly blocks: BlocksService,
    private readonly applications: ApplicationsService,
    private readonly catalog: CatalogService,
    private readonly company: CompanyService,
    private readonly matching: MatchingService,
    private readonly views: ListingViewsService,
  ) {}

  private async savedSet(talentId: string, listingIds: string[]) {
    if (listingIds.length === 0) return new Set<string>();
    const rows = await this.db.savedListing.findMany({
      where: { talentId, listingId: { in: listingIds } },
      select: { listingId: true },
    });
    return new Set(rows.map((r) => r.listingId));
  }

  async list(
    user: AuthUser,
    type: "COLLAB" | "CASTING" | "ALL",
    query: FeedQuery,
  ) {
    const [profile, blocked] = await Promise.all([
      this.talent.feedProfile(user.talentId as string),
      this.blocks.blockedCompanies(user.id),
    ]);
    const page = await this.feed.feed(type, query, {
      memberId: user.id,
      blockedCompanyIds: blocked,
      ...profile,
    });
    const talentId = user.talentId as string;
    const [me, saved] = await Promise.all([
      this.matching
        .talents([talentId])
        .then((map) => map.get(talentId) ?? null),
      this.savedSet(
        talentId,
        page.items.map((c) => c.id),
      ),
    ]);
    return {
      ...page,
      items: page.items.map((card) => ({
        ...card,
        isSaved: saved.has(card.id),
        matchPercent: me
          ? matchPercent(
              {
                ...card,
                nicheCodes: card.requirements.nicheCodes,
                followerMin: card.requirements.followerMin,
                followerMax: card.requirements.followerMax,
              },
              me,
            )
          : null,
      })),
    };
  }

  async summary(user: AuthUser) {
    const talentId = user.talentId as string;
    const [profile, blocked, me] = await Promise.all([
      this.talent.feedProfile(talentId),
      this.blocks.blockedCompanies(user.id),
      this.matching
        .talents([talentId])
        .then((map) => map.get(talentId) ?? null),
    ]);
    const { recentCount, cards } = await this.feed.summaryCandidates({
      memberId: user.id,
      blockedCompanyIds: blocked,
      ...profile,
    });
    const percents = me
      ? cards.map((card) =>
          matchPercent(
            {
              ...card,
              nicheCodes: card.requirements.nicheCodes,
              followerMin: card.requirements.followerMin,
              followerMax: card.requirements.followerMax,
            },
            me,
          ),
        )
      : [];
    const validPercents = percents.filter((p): p is number => p !== null);
    const matched = validPercents.filter((p) => p >= 50).length;
    return {
      newMatches: recentCount > 0 ? recentCount : matched,
      topMatchPercent:
        validPercents.length > 0 ? Math.max(...validPercents) : null,
    };
  }

  async saved(user: AuthUser, query: SavedQuery) {
    const talentId = user.talentId as string;
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db.savedListing.findMany({
      where: {
        talentId,
        listing: { status: "LIVE" },
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.at) } },
                { createdAt: new Date(after.at), listingId: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { listingId: "desc" }],
      take: query.limit + 1,
      select: { listingId: true, createdAt: true },
    });
    const slice = rows.slice(0, query.limit);
    const [dtos, me] = await Promise.all([
      this.listings.cachedDtos(slice.map((r) => r.listingId)),
      this.matching
        .talents([talentId])
        .then((map) => map.get(talentId) ?? null),
    ]);
    const page = toPage(
      rows,
      query.limit,
      (row) => {
        const card = dtos.get(row.listingId);
        if (!card) return null;
        return {
          ...card,
          isSaved: true,
          matchPercent: me
            ? matchPercent(
                {
                  ...card,
                  nicheCodes: card.requirements.nicheCodes,
                  followerMin: card.requirements.followerMin,
                  followerMax: card.requirements.followerMax,
                },
                me,
              )
            : null,
        };
      },
      (row) => ({ at: row.createdAt.toISOString(), id: row.listingId }),
    );
    return {
      ...page,
      items: page.items.filter((i): i is NonNullable<typeof i> => i !== null),
    };
  }

  async saveListing(user: AuthUser, listingId: string) {
    const talentId = user.talentId as string;
    const listing = await this.listings.load(listingId);
    if (listing.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
    await this.db.savedListing.upsert({
      where: { talentId_listingId: { talentId, listingId } },
      create: { talentId, listingId },
      update: {},
    });
    return { saved: true };
  }

  async unsaveListing(user: AuthUser, listingId: string) {
    const talentId = user.talentId as string;
    await this.db.savedListing.deleteMany({ where: { talentId, listingId } });
    return { saved: false };
  }

  /** Talent: LIVE listings (or ones they applied to). Company: own only. Staff: any. */
  async detail(user: AuthUser, listingId: string) {
    const listing = await this.listings.load(listingId);
    if (isStaff(user)) return this.listings.adminDetail(listingId);
    if (user.accountType === "COMPANY") {
      if (user.companySeatLocked) throw new DomainError("COMPANY_SEAT_LOCKED");
      if (listing.companyId !== user.companyId)
        throw new DomainError("LISTING_NOT_FOUND");
      return this.listings.ownerDto(listing);
    }
    const talentId = user.talentId as string;
    const mine = await this.applications.myApplicationFor(talentId, listingId);
    if (listing.status !== "LIVE" && mine.length === 0)
      throw new DomainError("LISTING_NOT_FOUND");
    const owner = await this.company.byId(listing.companyId);
    if (
      !owner ||
      (await this.blocks.blockedPeersOfCompany(listing.companyId)).includes(
        user.id,
      )
    )
      throw new DomainError("LISTING_NOT_FOUND");

    if (listing.status === "LIVE") await this.views.record(listingId, user.id);

    const disclosures = await this.catalog.latestDisclosures();
    const text = (code: string) => {
      const row = disclosures.find((d) => d.code === code);
      return row
        ? { code, version: row.version, text: label(row.body, user.locale) }
        : null;
    };
    const saved = await this.db.savedListing.findUnique({
      where: { talentId_listingId: { talentId, listingId } },
      select: { listingId: true },
    });
    const dto = await this.listings.cachedDto(listingId);
    const me = (await this.matching.talents([talentId])).get(talentId);
    return {
      ...dto,
      isSaved: saved !== null,
      matchPercent: me
        ? matchPercent(
            {
              ...dto,
              nicheCodes: dto.requirements.nicheCodes,
              followerMin: dto.requirements.followerMin,
              followerMax: dto.requirements.followerMax,
            },
            me,
          )
        : null,
      disclosureTexts: {
        ad: listing.type === "COLLAB" ? text(DISCLOSURE_CODES.ad) : null,
        scene: listing.type === "CASTING" ? text(DISCLOSURE_CODES.scene) : null,
        guardianNotice: listing.hasChildRoles
          ? text(DISCLOSURE_CODES.guardianNotice)
          : null,
      },
      myApplication: mine,
    };
  }
}
