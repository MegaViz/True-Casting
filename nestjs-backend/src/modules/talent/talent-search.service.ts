/**
 * Talent search for companies (M5.6): filters on the denormalised profile
 * columns (partial GIN / B-tree indexes WHERE visibility = 'VISIBLE'),
 * trigram name matching, keyset pagination per sort, and a count capped at
 * 1,000. Visibility: VISIBLE only, no blocks either way, minors only for
 * verified companies.
 */
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, encodeCursor } from "../../common/pagination/cursor";
import { PrismaService } from "../../core/prisma/prisma.service";
import { BlocksService } from "../blocks/blocks.service";
import { CatalogService } from "../catalog/catalog.service";
import { MatchingService } from "../matching/matching.service";
import { MediaService } from "../media/media.service";
import { ageOn } from "./talent.onboarding";

export interface TalentSearchFilters {
  categories?: string[];
  city?: number;
  languages?: string[];
  gender?: "MALE" | "FEMALE" | "OTHER";
  ageMin?: number;
  ageMax?: number;
  heightMin?: number;
  heightMax?: number;
  bodyType?: string;
  screenAge?: number;
  platform?: "INSTAGRAM" | "YOUTUBE" | "FACEBOOK";
  followersMin?: number;
  followersMax?: number;
  niche?: string;
  rateMin?: number;
  rateMax?: number;
  kycApproved?: boolean;
  hasShowreel?: boolean;
  engagementMin?: number;
  willingToTravel?: boolean;
  verifiedStats?: boolean;
  screenAgeMin?: number;
  screenAgeMax?: number;
  /** The company's post to compute the match for (default: newest LIVE). */
  listingId?: string;
  q?: string;
  sort: "relevance" | "followers" | "recent";
  cursor?: string;
  limit: number;
}

interface Row {
  id: string;
  handle: string;
  display_name: string;
  stage_name: string | null;
  gender: string | null;
  dob: Date | null;
  city_id: number | null;
  category_codes: string[];
  language_codes: string[];
  followers_total: bigint;
  primary_platform: string | null;
  min_rate_paise: bigint | null;
  day_rate_paise: bigint | null;
  kyc_status: string;
  profile_photo_media_id: string | null;
  completeness: number;
  last_active_at: Date | null;
  score: number;
  engagement_rate: Prisma.Decimal | null;
  niche_codes: string[] | null;
  reel_rate_paise: bigint | null;
}

/** Casting skill behind the "Willing to travel" switch of both apps. */
const TRAVEL_SKILL = "Willing to travel";

const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const COUNT_CAP = 1_000;

/** DOB bound for an age, as an IST calendar date. */
export function dobForAge(age: number, edge: "max" | "min"): string {
  const now = new Date(Date.now() + 330 * 60_000);
  const year = now.getUTCFullYear() - age - (edge === "min" ? 1 : 0);
  const date = new Date(Date.UTC(year, now.getUTCMonth(), now.getUTCDate()));
  if (edge === "min") date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class TalentSearchService {
  constructor(
    private readonly db: PrismaService,
    private readonly blocks: BlocksService,
    private readonly media: MediaService,
    private readonly catalog: CatalogService,
    private readonly matching: MatchingService,
  ) {}

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: declarative filter builder: one branch per query parameter
  private where(
    filters: TalentSearchFilters,
    viewer: AuthUser,
    blocked: string[],
    labels: { categories: string[]; niches: string[]; cityIds: number[] },
  ): Prisma.Sql[] {
    const clauses: Prisma.Sql[] = [
      Prisma.sql`tp.visibility = 'VISIBLE'`,
      Prisma.sql`EXISTS (SELECT 1 FROM "Member" m WHERE m.id = tp.member_id AND m.onboarding_step = 'DONE')`,
      Prisma.sql`tp.display_name <> ''`,
      Prisma.sql`cardinality(tp.category_codes) > 0`,
    ];
    if (!viewer.companyVerified) clauses.push(Prisma.sql`NOT tp.is_minor`);
    if (blocked.length > 0)
      clauses.push(Prisma.sql`tp.member_id <> ALL(${blocked}::uuid[])`);
    if (filters.categories?.length)
      clauses.push(
        Prisma.sql`tp.category_codes && ${filters.categories}::text[]`,
      );
    if (filters.languages?.length)
      clauses.push(
        Prisma.sql`tp.language_codes && ${filters.languages}::text[]`,
      );
    if (filters.city) clauses.push(Prisma.sql`tp.city_id = ${filters.city}`);
    if (filters.gender)
      clauses.push(Prisma.sql`tp.gender = ${filters.gender}::"Gender"`);
    if (filters.ageMin !== undefined)
      clauses.push(
        Prisma.sql`tp.dob <= ${dobForAge(filters.ageMin, "max")}::date`,
      );
    if (filters.ageMax !== undefined)
      clauses.push(
        Prisma.sql`tp.dob >= ${dobForAge(filters.ageMax, "min")}::date`,
      );
    if (filters.heightMin !== undefined)
      clauses.push(Prisma.sql`tc.height_cm >= ${filters.heightMin}`);
    if (filters.heightMax !== undefined)
      clauses.push(Prisma.sql`tc.height_cm <= ${filters.heightMax}`);
    if (filters.bodyType)
      clauses.push(Prisma.sql`tc.body_type = ${filters.bodyType}`);
    if (filters.screenAge !== undefined) {
      clauses.push(
        Prisma.sql`tc.screen_age_min <= ${filters.screenAge} AND tc.screen_age_max >= ${filters.screenAge}`,
      );
    }
    if (filters.platform) {
      clauses.push(
        Prisma.sql`EXISTS (SELECT 1 FROM social_accounts sa WHERE sa.talent_id = tp.id AND sa.platform = ${filters.platform}::"SocialPlatform")`,
      );
    }
    if (filters.followersMin !== undefined)
      clauses.push(Prisma.sql`tp.followers_total >= ${filters.followersMin}`);
    if (filters.followersMax !== undefined)
      clauses.push(Prisma.sql`tp.followers_total <= ${filters.followersMax}`);
    if (filters.niche)
      clauses.push(
        Prisma.sql`tcd.niche_codes @> ARRAY[${filters.niche}]::text[]`,
      );
    if (filters.rateMin !== undefined) {
      clauses.push(
        Prisma.sql`COALESCE(tp.min_rate_paise, tp.day_rate_paise) >= ${filters.rateMin}`,
      );
    }
    if (filters.rateMax !== undefined) {
      clauses.push(
        Prisma.sql`COALESCE(tp.min_rate_paise, tp.day_rate_paise) <= ${filters.rateMax}`,
      );
    }
    if (filters.kycApproved)
      clauses.push(Prisma.sql`tp.kyc_status = 'APPROVED'`);
    if (filters.hasShowreel) {
      clauses.push(
        Prisma.sql`EXISTS (SELECT 1 FROM talent_media tm WHERE tm.talent_id = tp.id AND tm.slot = 'SHOWREEL')`,
      );
    }
    if (filters.engagementMin !== undefined)
      clauses.push(
        Prisma.sql`EXISTS (SELECT 1 FROM social_accounts sa WHERE sa.talent_id = tp.id AND sa.engagement_rate >= ${filters.engagementMin})`,
      );
    if (filters.willingToTravel)
      clauses.push(Prisma.sql`tc.skills @> ARRAY[${TRAVEL_SKILL}]::text[]`);
    if (filters.verifiedStats)
      clauses.push(
        Prisma.sql`EXISTS (SELECT 1 FROM social_accounts sa WHERE sa.talent_id = tp.id AND sa.verified)`,
      );
    if (filters.screenAgeMin !== undefined)
      clauses.push(Prisma.sql`tc.screen_age_max >= ${filters.screenAgeMin}`);
    if (filters.screenAgeMax !== undefined)
      clauses.push(Prisma.sql`tc.screen_age_min <= ${filters.screenAgeMax}`);
    if (filters.q) {
      const like = likePattern(filters.q);
      clauses.push(
        Prisma.sql`(tp.handle = ${filters.q.replace(/^@/, "")} OR tp.display_name % ${filters.q} OR tp.stage_name % ${filters.q} OR tp.display_name ILIKE ${like} OR tp.stage_name ILIKE ${like}
          OR tp.category_codes && ${labels.categories}::text[] OR tcd.niche_codes && ${labels.niches}::text[] OR tp.city_id = ANY(${labels.cityIds}::int[])
          OR EXISTS (SELECT 1 FROM unnest(tc.skills) skill WHERE skill ILIKE ${like}))`,
      );
    }
    return clauses;
  }

  private sortSql(filters: TalentSearchFilters): { score: Prisma.Sql } {
    if (filters.sort === "followers")
      return { score: Prisma.sql`tp.followers_total::double precision` };
    if (filters.sort === "recent") {
      return {
        score: Prisma.sql`COALESCE(EXTRACT(EPOCH FROM tp.last_active_at), 0)::double precision`,
      };
    }
    if (filters.q) {
      return {
        score: Prisma.sql`GREATEST(similarity(tp.display_name, ${filters.q}), similarity(COALESCE(tp.stage_name, ''), ${filters.q}))::double precision`,
      };
    }
    return {
      score: Prisma.sql`(tp.completeness * 1e10 + tp.followers_total + CASE WHEN tp.open_to_opportunities THEN 5e11 ELSE 0 END)::double precision`,
    };
  }

  async search(viewer: AuthUser, filters: TalentSearchFilters) {
    const companyId = viewer.companyId as string;
    const blocked = await this.blocks.blockedPeersOfCompany(companyId);
    const [labels, matchListing] = await Promise.all([
      filters.q
        ? this.catalog.findByLabel(filters.q)
        : { categories: [], niches: [], cityIds: [] },
      this.matching.companyListing(companyId, filters.listingId),
    ]);
    const clauses = this.where(filters, viewer, blocked, labels);
    const { score } = this.sortSql(filters);
    const from = Prisma.sql`
      FROM talent_profiles tp
      LEFT JOIN talent_casting_details tc ON tc.talent_id = tp.id
      LEFT JOIN talent_creator_details tcd ON tcd.talent_id = tp.id`;
    const where = Prisma.join(clauses, " AND ");

    const after = decodeCursor<{ s: number; id: string }>(filters.cursor);
    const keyset = after
      ? Prisma.sql`AND (${score}, tp.id) < (${after.s}::double precision, ${after.id}::uuid)`
      : Prisma.empty;

    const rowsQuery = this.db.$queryRaw<Row[]>`
      SELECT tp.id, tp.handle::text AS handle, tp.display_name, tp.stage_name, tp.gender, tp.dob, tp.city_id, tp.category_codes,
             tp.language_codes, tp.followers_total, tp.primary_platform, tp.min_rate_paise, tp.day_rate_paise,
             tp.kyc_status, tp.profile_photo_media_id, tp.completeness, tp.last_active_at, ${score} AS score,
             tcd.niche_codes,
             (SELECT sa.engagement_rate FROM social_accounts sa
               WHERE sa.talent_id = tp.id AND sa.engagement_rate IS NOT NULL
               ORDER BY (sa.platform = tp.primary_platform) DESC NULLS LAST, sa.followers DESC LIMIT 1) AS engagement_rate,
             (SELECT (entry->>'pricePaise')::bigint FROM jsonb_array_elements(tcd.rate_card) entry
               WHERE entry->>'deliverable' = 'IG_REEL' LIMIT 1) AS reel_rate_paise
      ${from}
      WHERE ${where} ${keyset}
      ORDER BY score DESC, tp.id DESC
      LIMIT ${filters.limit + 1}`;

    const countQuery = filters.cursor
      ? Promise.resolve([{ count: -1 }])
      : this.db.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS count FROM (SELECT 1 ${from} WHERE ${where} LIMIT ${COUNT_CAP + 1}) capped`;
    const [rows, [{ count }]] = await Promise.all([rowsQuery, countQuery]);

    const page = rows.slice(0, filters.limit);
    const ids = page.map((row) => row.id);
    const [photos, matches, saved] = await Promise.all([
      this.media.viewsByIds(
        page
          .map((r) => r.profile_photo_media_id)
          .filter((id): id is string => Boolean(id)),
      ),
      this.matching.percents(matchListing, ids),
      this.db.shortlistItem.findMany({
        where: { talentId: { in: ids }, shortlist: { companyId } },
        select: { talentId: true, shortlistId: true },
      }),
    ]);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => ({
        id: row.id,
        handle: row.handle,
        displayName: row.display_name,
        stageName: row.stage_name,
        gender: row.gender,
        age: row.dob ? ageOn(row.dob) : null,
        cityId: row.city_id,
        categoryCodes: row.category_codes,
        languageCodes: row.language_codes,
        followersTotal: Number(row.followers_total),
        primaryPlatform: row.primary_platform,
        minRatePaise:
          row.min_rate_paise === null ? null : Number(row.min_rate_paise),
        dayRatePaise:
          row.day_rate_paise === null ? null : Number(row.day_rate_paise),
        kycVerified: row.kyc_status === "APPROVED",
        profilePhoto: row.profile_photo_media_id
          ? (photos.get(row.profile_photo_media_id) ?? null)
          : null,
        lastActiveAt: row.last_active_at,
        engagementRate:
          row.engagement_rate === null ? null : Number(row.engagement_rate),
        nicheCodes: row.niche_codes ?? [],
        reelRatePaise:
          row.reel_rate_paise === null ? null : Number(row.reel_rate_paise),
        matchPercent: matches.get(row.id) ?? null,
        shortlistIds: saved
          .filter((item) => item.talentId === row.id)
          .map((item) => item.shortlistId),
      })),
      nextCursor:
        rows.length > filters.limit && last
          ? encodeCursor({ s: last.score, id: last.id })
          : null,
      ...(count >= 0
        ? { total: Math.min(count, COUNT_CAP), totalCapped: count > COUNT_CAP }
        : {}),
    };
  }
}
