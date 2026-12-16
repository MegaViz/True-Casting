/**
 * Talent feeds (M5.2). One ranking query over LIVE listings (partial GIN
 * indexes WHERE status = 'LIVE'): featured boost + category/city/language/
 * niche overlap with the viewer's profile + recency. The top 500 ids per
 * member/type/filters are cached for 5 minutes and pages are sliced from
 * that list; cards come from the per-listing DTO cache.
 * Minors: no profile-based scoring (DPDP) and casting calls with child roles only.
 */
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { decodeCursor, encodeCursor } from "../../common/pagination/cursor";
import { CacheService } from "../../core/cache/cache.service";
import { sha256Hex } from "../../core/crypto/hmac";
import { PrismaService } from "../../core/prisma/prisma.service";
import type { FeedQuery } from "./dto/listings.dto";
import { ListingsService } from "./listings.service";

export interface FeedViewer {
  memberId: string;
  isMinor: boolean;
  categoryCodes: string[];
  languageCodes: string[];
  nicheCodes: string[];
  cityId: number | null;
  blockedCompanyIds: string[];
}

const MAX_RANKED = 500;
const FEED_TTL_SECONDS = 300;

@Injectable()
export class ListingsFeedService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly listings: ListingsService,
  ) {}

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: declarative filter builder: one branch per query parameter
  private filters(
    type: "COLLAB" | "CASTING" | "ALL",
    query: FeedQuery,
    viewer: FeedViewer,
  ): Prisma.Sql[] {
    const clauses: Prisma.Sql[] = [
      Prisma.sql`l.status = 'LIVE'`,
      Prisma.sql`l.accepting_applications`,
    ];
    if (type !== "ALL") {
      clauses.push(Prisma.sql`l.type = ${type}::"ListingType"`);
    }
    if (viewer.blockedCompanyIds.length > 0)
      clauses.push(
        Prisma.sql`l.company_id <> ALL(${viewer.blockedCompanyIds}::uuid[])`,
      );
    if (viewer.isMinor)
      clauses.push(
        type === "COLLAB"
          ? Prisma.sql`FALSE`
          : Prisma.sql`(l.type = 'CASTING'::"ListingType" AND l.has_child_roles)`,
      );
    if (query.payType)
      clauses.push(
        Prisma.sql`l.compensation_type = ${query.payType}::"CompensationType"`,
      );
    if (query.city)
      clauses.push(
        Prisma.sql`(l.city_ids @> ARRAY[${query.city}]::int[] OR l.is_remote)`,
      );
    if (query.lang?.length)
      clauses.push(Prisma.sql`l.language_codes && ${query.lang}::text[]`);
    const categories = [...(query.category ?? []), ...(query.role ?? [])];
    if (categories.length)
      clauses.push(Prisma.sql`l.category_codes && ${categories}::text[]`);
    if (query.platform)
      clauses.push(
        Prisma.sql`l.platforms @> ARRAY[${query.platform}]::"SocialPlatform"[]`,
      );
    if (query.age !== undefined) {
      clauses.push(
        type === "CASTING"
          ? Prisma.sql`EXISTS (SELECT 1 FROM listing_roles r WHERE r.listing_id = l.id
               AND (r.age_min IS NULL OR r.age_min <= ${query.age}) AND (r.age_max IS NULL OR r.age_max >= ${query.age}))`
          : type === "COLLAB"
            ? Prisma.sql`(l.age_min IS NULL OR l.age_min <= ${query.age}) AND (l.age_max IS NULL OR l.age_max >= ${query.age})`
            : Prisma.sql`((l.type = 'CASTING' AND EXISTS (SELECT 1 FROM listing_roles r WHERE r.listing_id = l.id
               AND (r.age_min IS NULL OR r.age_min <= ${query.age}) AND (r.age_max IS NULL OR r.age_max >= ${query.age})))
               OR (l.type = 'COLLAB' AND (l.age_min IS NULL OR l.age_min <= ${query.age}) AND (l.age_max IS NULL OR l.age_max >= ${query.age})))`,
      );
    }
    if (query.gender) {
      clauses.push(
        type === "CASTING"
          ? Prisma.sql`EXISTS (SELECT 1 FROM listing_roles r WHERE r.listing_id = l.id AND (r.gender IS NULL OR r.gender = ${query.gender}::"Gender"))`
          : type === "COLLAB"
            ? Prisma.sql`(l.gender_pref = '{}' OR l.gender_pref @> ARRAY[${query.gender}]::"Gender"[])`
            : Prisma.sql`((l.type = 'CASTING' AND EXISTS (SELECT 1 FROM listing_roles r WHERE r.listing_id = l.id AND (r.gender IS NULL OR r.gender = ${query.gender}::"Gender")))
               OR (l.type = 'COLLAB' AND (l.gender_pref = '{}' OR l.gender_pref @> ARRAY[${query.gender}]::"Gender"[])))`,
      );
    }
    if (query.q) {
      const like = `%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      clauses.push(Prisma.sql`(l.title % ${query.q} OR l.title ILIKE ${like})`);
    }
    return clauses;
  }

  private score(viewer: FeedViewer): Prisma.Sql {
    const featured = Prisma.sql`(CASE WHEN l.is_featured AND l.featured_until > now() THEN 1000 ELSE 0 END + CASE WHEN l.boosted_until > now() THEN 2000 ELSE 0 END)`;
    const recency = Prisma.sql`LEAST(EXTRACT(EPOCH FROM (now() - COALESCE(l.published_at, now()))) / 43200.0, 60)`;
    if (viewer.isMinor) return Prisma.sql`(${featured} - ${recency})`;
    const parts: Prisma.Sql[] = [featured];
    if (viewer.categoryCodes.length)
      parts.push(
        Prisma.sql`(CASE WHEN l.category_codes && ${viewer.categoryCodes}::text[] THEN 30 ELSE 0 END)`,
      );
    if (viewer.cityId)
      parts.push(
        Prisma.sql`(CASE WHEN l.city_ids @> ARRAY[${viewer.cityId}]::int[] THEN 20 ELSE 0 END)`,
      );
    if (viewer.languageCodes.length)
      parts.push(
        Prisma.sql`(CASE WHEN l.language_codes && ${viewer.languageCodes}::text[] THEN 15 ELSE 0 END)`,
      );
    if (viewer.nicheCodes.length)
      parts.push(
        Prisma.sql`(CASE WHEN l.niche_codes && ${viewer.nicheCodes}::text[] THEN 10 ELSE 0 END)`,
      );
    return Prisma.sql`(${Prisma.join(parts, " + ")} - ${recency})`;
  }

  private async rankedIds(
    type: "COLLAB" | "CASTING" | "ALL",
    query: FeedQuery,
    viewer: FeedViewer,
  ): Promise<string[]> {
    const { cursor: _cursor, limit: _limit, ...filterKey } = query;
    const key = `feed:${viewer.memberId}:${type}:${sha256Hex(JSON.stringify(filterKey)).slice(0, 16)}`;
    return this.cache.getOrSet(key, FEED_TTL_SECONDS, async () => {
      const orderBy =
        query.sort === "recent"
          ? Prisma.sql`l.published_at DESC NULLS LAST, l.id DESC`
          : Prisma.sql`${this.score(viewer)} DESC, l.published_at DESC, l.id DESC`;
      const rows = await this.db.$queryRaw<{ id: string }[]>`
        SELECT l.id
          FROM listings l
          JOIN company_profiles cp ON cp.id = l.company_id
         WHERE ${Prisma.join(this.filters(type, query, viewer), " AND ")}
         ORDER BY ${orderBy}
         LIMIT ${MAX_RANKED}`;
      return rows.map((row) => row.id);
    });
  }

  async feed(
    type: "COLLAB" | "CASTING" | "ALL",
    query: FeedQuery,
    viewer: FeedViewer,
  ) {
    const ids = await this.rankedIds(type, query, viewer);
    const offset = decodeCursor<{ o: number }>(query.cursor)?.o ?? 0;
    const pageIds = ids.slice(offset, offset + query.limit);
    const dtos = await this.listings.cachedDtos(pageIds);
    const cards = pageIds.flatMap((id) => {
      const card = dtos.get(id);
      return card && card.status === "LIVE" ? [card] : [];
    });
    const next = offset + query.limit;
    return {
      items: cards,
      total: ids.length,
      totalCapped: ids.length === MAX_RANKED,
      nextCursor: next < ids.length ? encodeCursor({ o: next }) : null,
    };
  }

  async summaryCandidates(viewer: FeedViewer) {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const clauses = this.filters("ALL", { limit: 50 }, viewer);
    const rows = await this.db.$queryRaw<
      { id: string; published_at: Date | null }[]
    >`
      SELECT l.id, l.published_at
        FROM listings l
        JOIN company_profiles cp ON cp.id = l.company_id
       WHERE ${Prisma.join(clauses, " AND ")}
       ORDER BY ${this.score(viewer)} DESC, l.published_at DESC, l.id DESC
       LIMIT 50`;
    const dtos = await this.listings.cachedDtos(rows.map((r) => r.id));
    return {
      recentCount: rows.filter((r) => r.published_at && r.published_at >= since)
        .length,
      cards: rows.flatMap((r) => {
        const card = dtos.get(r.id);
        return card && card.status === "LIVE" ? [card] : [];
      }),
    };
  }
}
