/** GET /company/dashboard: the numbers of the company home (web and mobile). */
import { Controller, Get, Injectable } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { AccountType } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { ApiDoc } from "../../common/decorators/validation.decorators";
import { CacheService } from "../../core/cache/cache.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import { MediaService } from "../media/media.service";

const TTL_SECONDS = 30;
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** IST calendar day `daysAgo` days back, as a UTC date for DATE columns. */
const istDay = (daysAgo: number) =>
  new Date(
    new Date(Date.now() + IST_MS - daysAgo * DAY_MS).toISOString().slice(0, 10),
  );

@Injectable()
export class CompanyDashboardService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly media: MediaService,
  ) {}

  async dashboard(user: AuthUser) {
    const companyId = user.companyId as string;
    const [shared, unread] = await Promise.all([
      this.cache.getOrSet(`company:${companyId}:dashboard`, TTL_SECONDS, () =>
        this.build(companyId),
      ),
      this.db.chatReadState.count({
        where: {
          memberId: user.id,
          unreadCount: { gt: 0 },
          thread: { companyId },
        },
      }),
    ]);
    return { ...shared, unreadReplies: unread };
  }

  private async build(companyId: string) {
    const weekAgo = new Date(Date.now() - 7 * DAY_MS);
    const [totals] = await this.db.$queryRaw<
      {
        new_applicants: number;
        new_this_week: number;
        shortlisted: number;
        shortlisted_listings: number;
        active_conversations: number;
        views_7d: number;
        views_prev_7d: number;
      }[]
    >`
      SELECT
        (SELECT count(*) FROM applications a JOIN listings l ON l.id = a.listing_id
          WHERE l.company_id = ${companyId}::uuid AND l.status = 'LIVE' AND a.status = 'APPLIED')::int AS new_applicants,
        (SELECT count(*) FROM applications a
          WHERE a.company_id = ${companyId}::uuid AND a.created_at >= ${weekAgo}::timestamptz)::int AS new_this_week,
        (SELECT count(*) FROM applications a JOIN listings l ON l.id = a.listing_id
          WHERE l.company_id = ${companyId}::uuid AND l.status = 'LIVE' AND a.status = 'SHORTLISTED')::int AS shortlisted,
        (SELECT count(DISTINCT a.listing_id) FROM applications a JOIN listings l ON l.id = a.listing_id
          WHERE l.company_id = ${companyId}::uuid AND l.status = 'LIVE' AND a.status = 'SHORTLISTED')::int AS shortlisted_listings,
        (SELECT count(*) FROM chat_threads t
          WHERE t.company_id = ${companyId}::uuid AND t.status = 'OPEN')::int AS active_conversations,
        (SELECT COALESCE(sum(v.views), 0) FROM listing_view_days v JOIN listings l ON l.id = v.listing_id
          WHERE l.company_id = ${companyId}::uuid AND v.day > ${istDay(7)}::date)::int AS views_7d,
        (SELECT COALESCE(sum(v.views), 0) FROM listing_view_days v JOIN listings l ON l.id = v.listing_id
          WHERE l.company_id = ${companyId}::uuid AND v.day > ${istDay(14)}::date AND v.day <= ${istDay(7)}::date)::int AS views_prev_7d`;
    const liveListings = await this.liveListings(companyId);
    return {
      newApplicants: totals?.new_applicants ?? 0,
      newApplicantsThisWeek: totals?.new_this_week ?? 0,
      shortlisted: totals?.shortlisted ?? 0,
      shortlistedListings: totals?.shortlisted_listings ?? 0,
      activeConversations: totals?.active_conversations ?? 0,
      views7d: totals?.views_7d ?? 0,
      viewsPrev7d: totals?.views_prev_7d ?? 0,
      liveListing: liveListings[0] ?? null,
      liveListings,
    };
  }

  /** Up to 6 newest live posts with their pipeline counts. */
  private async liveListings(companyId: string) {
    const listings = await this.db.listing.findMany({
      where: { companyId, status: "LIVE" },
      orderBy: { publishedAt: "desc" },
      take: 6,
      select: {
        id: true,
        type: true,
        title: true,
        categoryCodes: true,
        cityIds: true,
        isRemote: true,
        compensationType: true,
        budgetMinPaise: true,
        budgetMaxPaise: true,
        barterValuePaise: true,
        reimbursementCapPaise: true,
        applyBy: true,
      },
    });
    if (listings.length === 0) return [];
    const listingIds = listings.map((l) => l.id);
    const startOfToday = new Date(istDay(0).getTime() - IST_MS);
    const [byStatus, reviewed, fresh, recent] = await Promise.all([
      this.db.application.groupBy({
        by: ["listingId", "status"],
        where: { listingId: { in: listingIds } },
        _count: { _all: true },
      }),
      this.db.application.groupBy({
        by: ["listingId"],
        where: { listingId: { in: listingIds }, reviewedAt: { not: null } },
        _count: { _all: true },
      }),
      this.db.application.groupBy({
        by: ["listingId"],
        where: {
          listingId: { in: listingIds },
          createdAt: { gte: startOfToday },
        },
        _count: { _all: true },
      }),
      this.db.application.findMany({
        where: { listingId: { in: listingIds }, status: { not: "WITHDRAWN" } },
        orderBy: { createdAt: "desc" },
        take: 18,
        select: {
          listingId: true,
          talent: { select: { profilePhotoMediaId: true } },
        },
      }),
    ]);
    const photos = await this.media.viewsByIds(
      recent
        .map((row) => row.talent.profilePhotoMediaId)
        .filter((id): id is string => Boolean(id)),
    );
    const reviewedBy = new Map(
      reviewed.map((r) => [r.listingId, r._count._all]),
    );
    const freshBy = new Map(fresh.map((r) => [r.listingId, r._count._all]));
    return listings.map((listing) => {
      const rows = byStatus.filter((r) => r.listingId === listing.id);
      const count = (status: string) =>
        rows.find((row) => row.status === status)?._count._all ?? 0;
      const listingPhotos = recent
        .filter(
          (r) => r.listingId === listing.id && r.talent.profilePhotoMediaId,
        )
        .slice(0, 3)
        .map((r) => photos.get(r.talent.profilePhotoMediaId as string))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      return {
        id: listing.id,
        type: listing.type,
        title: listing.title,
        categoryCodes: listing.categoryCodes,
        cityIds: listing.cityIds,
        isRemote: listing.isRemote,
        compensationType: listing.compensationType,
        budgetMinPaise:
          listing.budgetMinPaise === null
            ? null
            : Number(listing.budgetMinPaise),
        budgetMaxPaise:
          listing.budgetMaxPaise === null
            ? null
            : Number(listing.budgetMaxPaise),
        barterValuePaise:
          listing.barterValuePaise === null
            ? null
            : Number(listing.barterValuePaise),
        reimbursementCapPaise:
          listing.reimbursementCapPaise === null
            ? null
            : Number(listing.reimbursementCapPaise),
        applyBy: listing.applyBy,
        applied: rows
          .filter((row) => row.status !== "WITHDRAWN")
          .reduce((total, row) => total + row._count._all, 0),
        reviewed: reviewedBy.get(listing.id) ?? 0,
        shortlisted: count("SHORTLISTED"),
        selected: count("SELECTED"),
        newSinceYesterday: freshBy.get(listing.id) ?? 0,
        recentPhotos: listingPhotos,
      };
    });
  }
}

@AccountType("COMPANY")
@Controller("api/v1/company")
export class CompanyDashboardController {
  constructor(private readonly dashboards: CompanyDashboardService) {}

  @RateLimit("search")
  @ApiDoc({ summary: "Company home numbers and live post", tags: ["company"] })
  @Get("dashboard")
  async dashboard(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.dashboards.dashboard(user) };
  }
}
