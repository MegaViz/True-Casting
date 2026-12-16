/** Loads what `matchPercent` compares, in batches (no query per row). */
import { Injectable } from "@nestjs/common";
import type { Listing, ListingRole } from "@prisma/client";
import { DomainError } from "../../core/errors/domain-error";
import { PrismaService } from "../../core/prisma/prisma.service";
import { type MatchListing, type MatchTalent, matchPercent } from "./match";

type MatchableListing = Pick<
  Listing,
  | "type"
  | "categoryCodes"
  | "cityIds"
  | "isRemote"
  | "languageCodes"
  | "nicheCodes"
  | "followerMin"
  | "followerMax"
> & { roles: Pick<ListingRole, "gender" | "ageMin" | "ageMax">[] };

const n = (value: bigint | null) => (value === null ? null : Number(value));

export const toMatchListing = (listing: MatchableListing): MatchListing => ({
  type: listing.type,
  categoryCodes: listing.categoryCodes,
  cityIds: listing.cityIds,
  isRemote: listing.isRemote,
  languageCodes: listing.languageCodes,
  nicheCodes: listing.nicheCodes,
  followerMin: n(listing.followerMin),
  followerMax: n(listing.followerMax),
  roles: listing.roles.map(({ gender, ageMin, ageMax }) => ({
    gender,
    ageMin,
    ageMax,
  })),
});

@Injectable()
export class MatchingService {
  constructor(private readonly db: PrismaService) {}

  /**
   * The company's post to compare with: the given one, else its newest LIVE
   * post, else null. Another company's post is reported as missing.
   */
  async companyListing(
    companyId: string,
    listingId?: string,
  ): Promise<MatchListing | null> {
    const listing = await this.db.listing.findFirst({
      where: listingId
        ? { id: listingId, companyId }
        : { companyId, status: "LIVE" },
      orderBy: { publishedAt: "desc" },
      include: { roles: true },
    });
    if (!listing && listingId) throw new DomainError("LISTING_NOT_FOUND");
    return listing ? toMatchListing(listing) : null;
  }

  async talents(talentIds: string[]): Promise<Map<string, MatchTalent>> {
    const rows = await this.db.talentProfile.findMany({
      where: { id: { in: [...new Set(talentIds)] } },
      select: {
        id: true,
        isMinor: true,
        categoryCodes: true,
        cityId: true,
        languageCodes: true,
        followersTotal: true,
        gender: true,
        creator: { select: { nicheCodes: true } },
        casting: { select: { screenAgeMin: true, screenAgeMax: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          isMinor: row.isMinor,
          categoryCodes: row.categoryCodes,
          cityId: row.cityId,
          languageCodes: row.languageCodes,
          nicheCodes: row.creator?.nicheCodes ?? [],
          followersTotal: Number(row.followersTotal),
          gender: row.gender,
          screenAgeMin: row.casting?.screenAgeMin ?? null,
          screenAgeMax: row.casting?.screenAgeMax ?? null,
        },
      ]),
    );
  }

  /** Percent per talent for one post; talents without one are null. */
  async percents(
    listing: MatchListing | null,
    talentIds: string[],
  ): Promise<Map<string, number | null>> {
    if (!listing) return new Map();
    const talents = await this.talents(talentIds);
    return new Map(
      [...talents].map(([id, talent]) => [id, matchPercent(listing, talent)]),
    );
  }
}
