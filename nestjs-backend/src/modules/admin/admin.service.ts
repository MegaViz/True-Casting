/**
 * Staff read models and tools: dashboard counts (cached 30 s), user search
 * and 360° detail, team management, audit log, analytics, queue inspection.
 * These are read-only aggregations across modules for the admin panel;
 * every write goes through the owning module's service.
 */
import { Injectable } from "@nestjs/common";
import type { MediaKind, MemberRole } from "@prisma/client";
import { Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { hasPermission, isSection } from "../../common/auth/permissions";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import { label } from "../../core/i18n/i18n.service";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { QueueService } from "../../core/queue/queue.service";
import { QUEUES, type QueueName } from "../../core/queue/queues";
import { SessionService } from "../../core/session/session.service";
import { type HandleOwner, HandlesService } from "../handles/handles.service";
import { DOCUMENT_REVIEW_TTL_SECONDS } from "../media/media.policy";
import { MediaService } from "../media/media.service";
import { publicTalentCacheKey, TalentService } from "../talent/talent.service";
import { addDays, istDay, istMidnight } from "./insights.rules";

type Actor = AuditActor & { user: AuthUser };

/** Kinds staff may open through the audited document link. */
const REVIEWABLE_MEDIA_KINDS: MediaKind[] = [
  "KYC_DOC",
  "SELFIE",
  "VERIFICATION_DOC",
  "AUDITION",
  "BANNER",
];

/** Aggregates without GROUP BY always return exactly one row. */
const one = <T>(rows: T[]): T => {
  const [row] = rows;
  if (!row) throw new Error("Aggregate query returned no row");
  return row;
};

const startOfTodayIst = () => {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) -
      330 * 60_000,
  );
};

const startOfMonthIst = () => {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 330 * 60_000,
  );
};

const DASHBOARD_KEY = "admin:dashboard";
const REVENUE_TARGET_KEY = "monthly_revenue_target_paise";

/** City and verification filters, on whichever profile the member has. */
function memberFilters(query: {
  city?: number;
  verified?: "true" | "false";
}): Prisma.MemberWhereInput[] {
  const and: Prisma.MemberWhereInput[] = [];
  if (query.city)
    and.push({
      OR: [
        { talentProfile: { cityId: query.city } },
        { companyProfile: { cityId: query.city } },
        { companyMembership: { company: { cityId: query.city } } },
      ],
    });
  if (query.verified) {
    const isVerified: Prisma.MemberWhereInput = {
      OR: [
        { talentProfile: { kycStatus: "APPROVED" } },
        { companyProfile: { verificationStatus: "VERIFIED" } },
        { companyMembership: { company: { verificationStatus: "VERIFIED" } } },
      ],
    };
    and.push(query.verified === "true" ? isVerified : { NOT: isVerified });
  }
  return and;
}

const TALENT_ROW = {
  id: true,
  displayName: true,
  isMinor: true,
  kycStatus: true,
  cityId: true,
  categoryCodes: true,
  guardianConsent: { select: { status: true } },
  socialAccounts: { where: { verified: true }, select: { id: true } },
  _count: { select: { applications: true } },
} satisfies Prisma.TalentProfileSelect;

const COMPANY_ROW = {
  id: true,
  companyName: true,
  verificationStatus: true,
  cityId: true,
  categoryCode: true,
  wallet: { select: { balance: true } },
  _count: { select: { listings: true } },
} satisfies Prisma.CompanyProfileSelect;

function talentRow(
  t: Prisma.TalentProfileGetPayload<{ select: typeof TALENT_ROW }>,
) {
  const badges = [
    t.kycStatus === "APPROVED" && "ID",
    t.socialAccounts.length > 0 && "Stats",
    t.guardianConsent?.status === "APPROVED" && "Guardian",
  ].filter((badge): badge is string => Boolean(badge));
  return {
    id: t.id,
    displayName: t.displayName,
    isMinor: t.isMinor,
    kycStatus: t.kycStatus,
    cityId: t.cityId,
    categoryCodes: t.categoryCodes,
    badges,
    applicationsCount: t._count.applications,
  };
}

const companyRow = (
  c: Prisma.CompanyProfileGetPayload<{ select: typeof COMPANY_ROW }>,
  planLabel: string | null,
) => ({
  id: c.id,
  companyName: c.companyName,
  verificationStatus: c.verificationStatus,
  cityId: c.cityId,
  categoryCode: c.categoryCode,
  campaignsCount: c._count.listings,
  credits: c.wallet?.balance ?? 0,
  planLabel,
});

@Injectable()
export class AdminService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly queues: QueueService,
    private readonly audit: AuditWriter,
    private readonly sessions: SessionService,
    private readonly media: MediaService,
    private readonly talent: TalentService,
    private readonly handles: HandlesService,
  ) {}

  /** Staff rename of a member's public handle (impersonation fixes); audited, no 30-day limit. */
  async renameHandle(actor: Actor, memberId: string, handle: string) {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: {
        talentProfile: { select: { id: true } },
        companyProfile: { select: { id: true } },
      },
    });
    const owner: HandleOwner | null = member?.talentProfile
      ? { talentId: member.talentProfile.id }
      : member?.companyProfile
        ? { companyId: member.companyProfile.id }
        : null;
    if (!owner) throw new DomainError("PROFILE_NOT_FOUND");
    const result = await this.handles.claim(owner, handle, actor);
    if ("talentId" in owner)
      await this.cache.del(publicTalentCacheKey(owner.talentId));
    else await this.cache.delByTag(`company:${owner.companyId}`);
    return {
      memberId,
      handle: result.handle,
      history: await this.handles.history(owner),
    };
  }

  dashboard() {
    return this.cache.getOrSet(DASHBOARD_KEY, 30, async () => {
      const today = startOfTodayIst();
      const slaCutoff = new Date(Date.now() - 24 * 3_600_000);
      // Five queries instead of nineteen: the API pool holds 12 connections.
      // Member.createdAt is timestamp (UTC) without time zone, hence the cast.
      const [membersRows, listingRows, queueRows, reports, latest] =
        await Promise.all([
          this.db.$queryRaw<
            {
              talent_today: number;
              company_today: number;
              talent_total: number;
              company_total: number;
              restricted: number;
            }[]
          >`SELECT
            count(*) FILTER (WHERE account_type = 'TALENT' AND "createdAt" >= ${today}::timestamptz AT TIME ZONE 'UTC')::int AS talent_today,
            count(*) FILTER (WHERE account_type = 'COMPANY' AND "createdAt" >= ${today}::timestamptz AT TIME ZONE 'UTC')::int AS company_today,
            count(*) FILTER (WHERE account_type = 'TALENT' AND status <> 'DELETED')::int AS talent_total,
            count(*) FILTER (WHERE account_type = 'COMPANY' AND status <> 'DELETED')::int AS company_total,
            count(*) FILTER (WHERE status IN ('SUSPENDED', 'BLOCKED'))::int AS restricted
          FROM "Member"`,
          this.db.$queryRaw<
            { under_review: number; live: number; created_today: number }[]
          >`SELECT
            count(*) FILTER (WHERE status = 'UNDER_REVIEW')::int AS under_review,
            count(*) FILTER (WHERE status = 'LIVE')::int AS live,
            count(*) FILTER (WHERE created_at >= ${today}::timestamptz)::int AS created_today
          FROM listings`,
          this.db.$queryRaw<
            {
              companies: number;
              sla_breaches: number;
              kyc: number;
              minors: number;
              flagged: number;
              applications_today: number;
              unlocks_today: number;
              verified_companies: number;
              revenue_paise: bigint;
            }[]
          >`SELECT
            (SELECT count(*) FROM company_verifications WHERE status = 'UNDER_REVIEW')::int AS companies,
            (SELECT count(*) FROM company_verifications WHERE status = 'UNDER_REVIEW' AND submitted_at < ${slaCutoff}::timestamptz)::int AS sla_breaches,
            (SELECT count(*) FROM kyc_submissions WHERE status = 'PENDING')::int AS kyc,
            (SELECT count(*) FROM guardian_consents WHERE status = 'PENDING' AND archived_at IS NULL)::int AS minors,
            (SELECT count(*) FROM chat_messages WHERE moderation = 'FLAGGED')::int AS flagged,
            (SELECT count(*) FROM applications WHERE created_at >= ${today}::timestamptz)::int AS applications_today,
            (SELECT count(*) FROM chat_threads WHERE unlocked_at >= ${today}::timestamptz)::int AS unlocks_today,
            (SELECT count(*) FROM company_profiles WHERE verification_status = 'VERIFIED')::int AS verified_companies,
            (SELECT COALESCE(sum(total_paise), 0) FROM orders WHERE status = 'PAID' AND fulfilled_at >= ${startOfMonthIst()}::timestamptz)::bigint AS revenue_paise`,
          this.db.report.groupBy({
            by: ["priority", "source"],
            where: { status: { not: "RESOLVED" } },
            _count: { _all: true },
          }),
          this.db.member.findMany({
            where: { accountType: { not: null }, status: { not: "DELETED" } },
            orderBy: { createdAt: "desc" },
            take: 4,
            select: {
              id: true,
              accountType: true,
              createdAt: true,
              firstName: true,
              username: true,
              talentProfile: {
                select: { displayName: true, isMinor: true, cityId: true },
              },
              companyProfile: { select: { companyName: true, cityId: true } },
            },
          }),
        ]);
      const members = one(membersRows);
      const listingCounts = one(listingRows);
      const queueCounts = one(queueRows);
      return {
        totals: {
          talent: members.talent_total,
          companies: members.company_total,
          verifiedCompanies: queueCounts.verified_companies,
          activeCampaigns: listingCounts.live,
          suspendedAccounts: members.restricted,
          revenueThisMonthPaise: Number(queueCounts.revenue_paise),
        },
        latestSignups: latest.map((m) => ({
          id: m.id,
          accountType: m.accountType,
          name:
            m.talentProfile?.displayName ||
            m.companyProfile?.companyName ||
            m.firstName ||
            m.username,
          minor: m.talentProfile?.isMinor ?? false,
          cityId: m.talentProfile?.cityId ?? m.companyProfile?.cityId ?? null,
          createdAt: m.createdAt,
        })),
        pendingVerifications: {
          companies: queueCounts.companies,
          kyc: queueCounts.kyc,
          minors: queueCounts.minors,
        },
        listingsUnderReview: listingCounts.under_review,
        openReportsByPriority: reports.reduce<Record<string, number>>(
          (acc, row) => {
            const key = `P${row.priority}`;
            acc[key] = (acc[key] ?? 0) + row._count._all;
            return acc;
          },
          {},
        ),
        openReportsBySource: reports.reduce(
          (acc, row) => {
            if (row.source === "AUTO_FLAG") acc.autoFlag += row._count._all;
            else acc.user += row._count._all;
            return acc;
          },
          { autoFlag: 0, user: 0 },
        ),
        flaggedMessages: queueCounts.flagged,
        slaBreaches: queueCounts.sla_breaches,
        today: {
          talentSignups: members.talent_today,
          companySignups: members.company_today,
          listings: listingCounts.created_today,
          applications: queueCounts.applications_today,
          unlocks: queueCounts.unlocks_today,
        },
        trends: await this.trends(),
        urgent: await this.urgent(),
        revenueTargetPaise: await this.revenueTarget(),
        generatedAt: new Date().toISOString(),
      };
    });
  }

  /**
   * Member ids whose email contains `q`. `email` is citext, which gin_trgm_ops
   * cannot index, so the query matches the `members_search_trgm` expression.
   */
  private async emailMatches(q: string): Promise<string[]> {
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Member"
       WHERE email::text ILIKE ${`%${q.replace(/[\\%_]/g, "\\$&")}%`}
       LIMIT 100`;
    return rows.map((row) => row.id);
  }

  async users(query: {
    q?: string;
    type?: "TALENT" | "COMPANY" | "STAFF";
    status?: string;
    city?: number;
    verified?: "true" | "false";
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const q = query.q?.trim();
    const where: Prisma.MemberWhereInput = {
      ...(query.type === "STAFF"
        ? { role: { not: "member" } }
        : query.type
          ? { accountType: query.type }
          : {}),
      ...(query.status
        ? { status: query.status as Prisma.MemberWhereInput["status"] }
        : {}),
      ...(q
        ? {
            OR: [
              { username: { contains: q.toLowerCase() } },
              { id: { in: await this.emailMatches(q) } },
              { phoneE164: { contains: q.replace(/\s/g, "") } },
              { firstName: { contains: q, mode: "insensitive" } },
              {
                talentProfile: {
                  displayName: { contains: q, mode: "insensitive" },
                },
              },
              {
                companyProfile: {
                  companyName: { contains: q, mode: "insensitive" },
                },
              },
              {
                companyMembership: {
                  company: {
                    companyName: { contains: q, mode: "insensitive" },
                  },
                },
              },
            ],
          }
        : {}),
      AND: [
        ...memberFilters(query),
        ...(after
          ? [
              {
                OR: [
                  { createdAt: { lt: new Date(after.at) } },
                  { createdAt: new Date(after.at), id: { lt: after.id } },
                ],
              },
            ]
          : []),
      ],
    };
    const rows = await this.db.member.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      include: {
        talentProfile: { select: TALENT_ROW },
        companyProfile: { select: COMPANY_ROW },
        companyMembership: {
          select: {
            role: true,
            status: true,
            company: { select: COMPANY_ROW },
          },
        },
      },
    });
    const companyIds = rows.flatMap((row) => {
      const company = row.companyProfile ?? row.companyMembership?.company;
      return company ? [company.id] : [];
    });
    const actorIds = rows.flatMap((r) =>
      r.statusChangedBy ? [r.statusChangedBy] : [],
    );
    const [subscriptions, actors] = await Promise.all([
      this.db.subscription.findMany({
        where: {
          companyId: { in: companyIds },
          status: { in: ["ACTIVE", "PAST_DUE"] },
        },
        select: { companyId: true, plan: { select: { labels: true } } },
      }),
      this.db.member.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, firstName: true, username: true },
      }),
    ]);
    const plans = new Map(
      subscriptions.map((s) => [s.companyId, label(s.plan.labels, "en")]),
    );
    const actorNames = new Map(
      actors.map((a) => [a.id, a.firstName || a.username]),
    );
    return toPage(
      rows,
      query.limit,
      (row) => {
        const company = row.companyProfile ?? row.companyMembership?.company;
        return {
          id: row.id,
          role: row.role,
          accountType: row.accountType,
          status: row.status,
          name:
            row.talentProfile?.displayName ||
            row.companyProfile?.companyName ||
            [row.firstName, row.lastName].filter(Boolean).join(" ") ||
            row.username,
          email: row.email,
          phone: row.phoneE164,
          talent: row.talentProfile && talentRow(row.talentProfile),
          company: company
            ? companyRow(company, plans.get(company.id) ?? null)
            : null,
          companyRole: row.companyMembership?.role ?? null,
          statusReason: row.statusReason,
          statusChangedAt: row.statusChangedAt,
          suspendedUntil: row.suspendedUntil,
          actionedBy: row.statusChangedBy
            ? (actorNames.get(row.statusChangedBy) ?? null)
            : null,
          lastSeenAt: row.lastSeenAt,
          createdAt: row.createdAt,
        };
      },
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  /** 360° view for support; reading it is audited. */
  async user(actor: Actor, memberId: string) {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      include: {
        talentProfile: true,
        companyProfile: { include: { wallet: true } },
        companyMembership: {
          select: {
            role: true,
            status: true,
            company: { select: { id: true, companyName: true } },
          },
        },
      },
    });
    if (!member) throw new DomainError("NOT_FOUND");
    const talentId = member.talentProfile?.id;
    const companyId = member.companyProfile?.id;
    const [
      sessions,
      applications,
      listings,
      threads,
      reportsAgainst,
      reportsFiled,
      ledger,
      actions,
    ] = await Promise.all([
      this.db.refreshToken.findMany({
        where: { memberId, revokedAt: null, expiresAt: { gt: new Date() } },
        select: {
          family: true,
          clientKind: true,
          deviceId: true,
          appVersion: true,
          createdAt: true,
          lastUsedAt: true,
          ipAddress: true,
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      talentId
        ? this.db.application.findMany({
            where: { talentId },
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              id: true,
              listingId: true,
              status: true,
              createdAt: true,
            },
          })
        : [],
      companyId
        ? this.db.listing.findMany({
            where: { companyId },
            orderBy: { updatedAt: "desc" },
            take: 20,
            select: {
              id: true,
              title: true,
              type: true,
              status: true,
              updatedAt: true,
            },
          })
        : [],
      this.db.chatThread.findMany({
        where: {
          OR: [
            { companyMemberId: memberId },
            { talentMemberId: memberId },
            ...(companyId ? [{ companyId }] : []),
          ],
        },
        orderBy: { updatedAt: "desc" },
        take: 20,
        select: {
          id: true,
          listingId: true,
          status: true,
          refundStatus: true,
          lastMessageAt: true,
        },
      }),
      this.db.report.findMany({
        where: { targetMemberId: memberId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      this.db.report.count({ where: { reporterMemberId: memberId } }),
      companyId
        ? this.db.creditLedger.findMany({
            where: { companyId },
            orderBy: { id: "desc" },
            take: 20,
          })
        : [],
      this.db.moderationAction.findMany({
        where: { targetType: "MEMBER", targetId: memberId },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
    ]);
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "users.read",
        entityType: "member",
        entityId: memberId,
      }),
    );
    // Everything secret or counting towards a lock stays out; the admin sees method and lock end only.
    const {
      passwordHash: _p,
      mfaTotpSecretEnc: _m,
      mfaRecoveryHashes: _r,
      mfaLastTimeStep: _t,
      mfaFailedCount: _f,
      mfaLockLevel: _l,
      authVersion: _a,
      ...safeMember
    } = member;
    return {
      member: safeMember,
      sessions,
      applications,
      listings,
      threads,
      reportsAgainst,
      reportsFiled,
      talentDetail: talentId ? await this.talent.ownView(talentId) : null,
      companyDetail: member.companyProfile
        ? {
            categoryCode: member.companyProfile.categoryCode,
            cityId: member.companyProfile.cityId,
            planLabel: await this.planLabel(member.companyProfile.id),
            listingsCount: await this.db.listing.count({
              where: { companyId: member.companyProfile.id },
            }),
          }
        : null,
      ledger: ledger.map((row) => ({ ...row, id: row.id.toString() })),
      moderationHistory: actions,
    };
  }

  private async planLabel(companyId: string): Promise<string | null> {
    const row = await this.db.subscription.findFirst({
      where: { companyId, status: { in: ["ACTIVE", "PAST_DUE"] } },
      select: { plan: { select: { labels: true } } },
    });
    return row ? label(row.plan.labels, "en") : null;
  }

  // ------------------------------------------------------------------ search

  /** Header search; each group only for staff who may open that section. */
  async search(user: AuthUser, q: string) {
    const contains = { contains: q, mode: "insensitive" as const };
    const take = 5;
    const isId = /^[0-9a-f-]{36}$/i.test(q);
    const [users, reports, payments, listings] = await Promise.all([
      hasPermission(user, "users.read")
        ? this.users({ q, limit: take }).then((page) =>
            page.items.map(({ id, name, accountType, status }) => ({
              id,
              name,
              accountType,
              status,
            })),
          )
        : [],
      hasPermission(user, "reports.resolve")
        ? this.db.report.findMany({
            where: {
              OR: [
                ...(isId ? [{ id: q }, { targetMemberId: q }] : []),
                { details: contains },
              ],
            },
            orderBy: { createdAt: "desc" },
            take,
            select: { id: true, reason: true, status: true, priority: true },
          })
        : [],
      hasPermission(user, "payments.manage")
        ? this.paymentMatches(q, take)
        : [],
      hasPermission(user, "listings.moderate")
        ? this.db.listing.findMany({
            where: { OR: [{ title: contains }, ...(isId ? [{ id: q }] : [])] },
            orderBy: { updatedAt: "desc" },
            take,
            select: { id: true, title: true, status: true },
          })
        : [],
    ]);
    return { users, reports, payments, listings };
  }

  private async paymentMatches(q: string, take: number) {
    const contains = { contains: q, mode: "insensitive" as const };
    const companies = await this.db.companyProfile.findMany({
      where: { companyName: contains },
      select: { id: true, companyName: true },
      take: 50,
    });
    const orders = await this.db.order.findMany({
      where: {
        OR: [
          { companyId: { in: companies.map((c) => c.id) } },
          { invoice: { invoiceNumber: contains } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        status: true,
        totalPaise: true,
        billingSnapshot: true,
        invoice: { select: { invoiceNumber: true } },
      },
    });
    return orders.map((order) => ({
      id: order.id,
      status: order.status,
      totalPaise: Number(order.totalPaise),
      companyName: (order.billingSnapshot as { name?: string }).name ?? "",
      invoiceNumber: order.invoice?.invoiceNumber ?? null,
    }));
  }

  // ------------------------------------------------------------------ revenue target

  async revenueTarget(): Promise<number | null> {
    const row = await this.db.appConfig.findUnique({
      where: { key: REVENUE_TARGET_KEY },
    });
    return typeof row?.value === "number" ? row.value : null;
  }

  async setRevenueTarget(actor: Actor, paise: number | null) {
    await runInTransaction(async (tx) => {
      const before = await tx.appConfig.findUnique({
        where: { key: REVENUE_TARGET_KEY },
      });
      if (paise === null)
        await tx.appConfig.deleteMany({ where: { key: REVENUE_TARGET_KEY } });
      else
        await tx.appConfig.upsert({
          where: { key: REVENUE_TARGET_KEY },
          create: {
            key: REVENUE_TARGET_KEY,
            value: paise,
            updatedBy: actor.user.id,
          },
          update: { value: paise, updatedBy: actor.user.id },
        });
      await this.audit.write(tx, actor, {
        action: "revenue_target.update",
        entityType: "app_config",
        entityId: REVENUE_TARGET_KEY,
        before: { paise: before?.value ?? null },
        after: { paise },
      });
    });
    await this.cache.del(DASHBOARD_KEY);
    return { revenueTargetPaise: paise };
  }

  /** This month against the same days of last month, and this week's campaigns. */
  private async trends() {
    const month = startOfMonthIst();
    const ist = new Date(month.getTime() + 330 * 60_000);
    const prevMonth = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 1, 1) - 330 * 60_000,
    );
    // Never past the end of a shorter previous month.
    const prevEnd = new Date(
      Math.min(
        prevMonth.getTime() + (Date.now() - month.getTime()),
        month.getTime(),
      ),
    );
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const [row] = await this.db.$queryRaw<
      {
        talent: number;
        talent_prev: number;
        companies: number;
        companies_prev: number;
        revenue: bigint;
        revenue_prev: bigint;
        campaigns_week: number;
      }[]
    >`SELECT
        (SELECT count(*) FROM "Member" WHERE account_type = 'TALENT' AND "createdAt" >= ${month}::timestamptz AT TIME ZONE 'UTC')::int AS talent,
        (SELECT count(*) FROM "Member" WHERE account_type = 'TALENT' AND "createdAt" >= ${prevMonth}::timestamptz AT TIME ZONE 'UTC' AND "createdAt" < ${prevEnd}::timestamptz AT TIME ZONE 'UTC')::int AS talent_prev,
        (SELECT count(*) FROM "Member" WHERE account_type = 'COMPANY' AND "createdAt" >= ${month}::timestamptz AT TIME ZONE 'UTC')::int AS companies,
        (SELECT count(*) FROM "Member" WHERE account_type = 'COMPANY' AND "createdAt" >= ${prevMonth}::timestamptz AT TIME ZONE 'UTC' AND "createdAt" < ${prevEnd}::timestamptz AT TIME ZONE 'UTC')::int AS companies_prev,
        (SELECT COALESCE(sum(total_paise), 0) FROM orders WHERE status = 'PAID' AND fulfilled_at >= ${month}::timestamptz)::bigint AS revenue,
        (SELECT COALESCE(sum(total_paise), 0) FROM orders WHERE status = 'PAID' AND fulfilled_at >= ${prevMonth}::timestamptz AND fulfilled_at < ${prevEnd}::timestamptz)::bigint AS revenue_prev,
        (SELECT count(*) FROM listings WHERE created_at >= ${weekAgo}::timestamptz)::int AS campaigns_week`;
    const r = one(row ? [row] : []);
    return {
      talent: { current: r.talent, previous: r.talent_prev },
      companies: { current: r.companies, previous: r.companies_prev },
      revenuePaise: {
        current: Number(r.revenue),
        previous: Number(r.revenue_prev),
      },
      campaignsThisWeek: r.campaigns_week,
    };
  }

  /** What cannot wait: reviews due within 4 hours (20h–24h old), P0/P1 reports, ending suspensions. */
  private async urgent() {
    const dueSoon = new Date(Date.now() - 20 * 3_600_000);
    const slaCutoff = new Date(Date.now() - 24 * 3_600_000);
    const [companies, kyc, minors, representatives, reports, suspensions] =
      await Promise.all([
        this.db.companyVerification.count({
          where: {
            status: "UNDER_REVIEW",
            submittedAt: { gte: slaCutoff, lt: dueSoon },
          },
        }),
        this.db.kycSubmission.count({
          where: {
            status: "PENDING",
            createdAt: { gte: slaCutoff, lt: dueSoon },
          },
        }),
        this.db.guardianConsent.count({
          where: {
            status: "PENDING",
            archivedAt: null,
            consentedAt: { gte: slaCutoff, lt: dueSoon },
          },
        }),
        this.db.companyRepresentativeId.count({
          where: {
            status: "PENDING",
            submittedAt: { gte: slaCutoff, lt: dueSoon },
          },
        }),
        this.db.report.count({
          where: { status: { not: "RESOLVED" }, priority: { lte: 1 } },
        }),
        this.db.member.count({
          where: {
            status: "SUSPENDED",
            suspendedUntil: { lte: new Date(Date.now() + 86_400_000) },
          },
        }),
      ]);
    return {
      verificationsDueSoon: companies + kyc + minors + representatives,
      highPriorityReports: reports,
      suspensionsEndingSoon: suspensions,
    };
  }

  // ------------------------------------------------------------------ team

  team() {
    return this.db.member.findMany({
      where: { role: { not: "member" } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        email: true,
        username: true,
        firstName: true,
        lastName: true,
        role: true,
        staffRole: { select: { id: true, name: true, sections: true } },
        status: true,
        mfaEnabledAt: true,
        mfaMethod: true,
        mfaLockedUntil: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });
  }

  invites() {
    return this.db.adminInvite.findMany({
      where: {
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        staffRole: { select: { id: true, name: true } },
        expiresAt: true,
        createdAt: true,
      },
    });
  }

  async revokeInvite(actor: Actor, inviteId: string) {
    await runInTransaction(async (tx) => {
      const updated = await tx.adminInvite.updateMany({
        where: { id: inviteId, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (updated.count !== 1) throw new DomainError("NOT_FOUND");
      await this.audit.write(tx, actor, {
        action: "staff.invite_revoke",
        entityType: "admin_invite",
        entityId: inviteId,
      });
    });
  }

  private async assertAnotherAdmin(excludeId: string) {
    const admins = await this.db.member.count({
      where: { role: "Admin", status: "ACTIVE", NOT: { id: excludeId } },
    });
    if (admins === 0) throw new DomainError("LAST_ADMIN");
  }

  /** Role enum and staff role for a role choice (a staff role, or the legacy Admin / Support). */
  async resolveStaffRole(input: {
    role?: Extract<MemberRole, "Admin" | "Support">;
    staffRoleId?: string;
  }): Promise<{
    role: Extract<MemberRole, "Admin" | "Support">;
    staffRoleId: string | null;
  }> {
    if (input.staffRoleId) {
      const found = await this.db.staffRole.findUnique({
        where: { id: input.staffRoleId },
      });
      if (!found) throw new DomainError("NOT_FOUND");
      return {
        role: found.isSystem ? "Admin" : "Support",
        staffRoleId: found.id,
      };
    }
    if (input.role === "Admin") {
      const superAdmin = await this.db.staffRole.findFirst({
        where: { isSystem: true },
      });
      return { role: "Admin", staffRoleId: superAdmin?.id ?? null };
    }
    if (input.role === "Support") return { role: "Support", staffRoleId: null };
    throw new DomainError("VALIDATION_ERROR", { role: "Choose a role" });
  }

  async changeRole(
    actor: Actor,
    memberId: string,
    input: {
      role?: Extract<MemberRole, "Admin" | "Support">;
      staffRoleId?: string;
    },
  ) {
    if (memberId === actor.user.id) throw new DomainError("CANNOT_MODIFY_SELF");
    const member = await this.db.member.findFirst({
      where: { id: memberId, role: { not: "member" } },
    });
    if (!member) throw new DomainError("NOT_FOUND");
    const next = await this.resolveStaffRole(input);
    if (
      actor.user.role !== "Admin" &&
      (next.role === "Admin" || member.role === "Admin")
    )
      throw new DomainError("FORBIDDEN");
    if (member.role === "Admin" && next.role !== "Admin")
      await this.assertAnotherAdmin(memberId);
    await runInTransaction(async (tx) => {
      await tx.member.update({
        where: { id: memberId },
        data: {
          role: next.role,
          staffRoleId: next.staffRoleId,
          sessionVersion: { increment: 1 },
        },
      });
      await this.audit.write(tx, actor, {
        action: "staff.role_change",
        entityType: "member",
        entityId: memberId,
        before: { role: member.role, staffRoleId: member.staffRoleId },
        after: next,
      });
    });
    await this.sessions.revokeMember(memberId);
    return { id: memberId, role: next.role, staffRoleId: next.staffRoleId };
  }

  // ------------------------------------------------------------------ staff roles

  async roles() {
    let rows = await this.db.staffRole.findMany({
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
      include: { _count: { select: { members: true } } },
    });
    if (rows.length === 0) {
      await this.db.staffRole.createMany({
        data: [
          {
            name: "Super Admin",
            description: "All sections and permissions",
            sections: [
              "dashboard",
              "verifications",
              "listings",
              "reports",
              "users",
              "payments",
              "pricing",
              "analytics",
              "team",
              "settings",
            ],
            isSystem: true,
          },
          {
            name: "Trust & Safety Lead",
            description: "Dashboard, Verifications, Listings, Reports, Users",
            sections: [
              "dashboard",
              "verifications",
              "listings",
              "reports",
              "users",
              "settings",
            ],
            isSystem: false,
          },
          {
            name: "Finance Manager",
            description: "Dashboard, Payments, Analytics",
            sections: ["dashboard", "payments", "analytics", "settings"],
            isSystem: false,
          },
          {
            name: "Support Moderator",
            description: "Dashboard, Reports, Users",
            sections: ["dashboard", "reports", "users", "settings"],
            isSystem: false,
          },
        ],
        skipDuplicates: true,
      });
      rows = await this.db.staffRole.findMany({
        orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
        include: { _count: { select: { members: true } } },
      });
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      sections: r.sections,
      isSystem: r.isSystem,
      members: r._count.members,
    }));
  }

  private assertSections(sections: string[]) {
    if (sections.includes("team"))
      throw new DomainError("VALIDATION_ERROR", {
        sections: "The team section is for Super Admins only",
      });
    const bad = sections.filter((s) => !isSection(s));
    if (bad.length > 0)
      throw new DomainError("VALIDATION_ERROR", {
        sections: `Unknown sections: ${bad.join(", ")}`,
      });
  }

  async createRole(
    actor: Actor,
    input: { name: string; description?: string; sections: string[] },
  ) {
    this.assertSections(input.sections);
    return runInTransaction(async (tx) => {
      const created = await tx.staffRole.create({
        data: {
          name: input.name,
          description: input.description ?? "",
          sections: [...new Set(input.sections)],
        },
      });
      await this.audit.write(tx, actor, {
        action: "staff.role_create",
        entityType: "staff_role",
        entityId: created.id,
        after: { name: created.name, sections: created.sections },
      });
      return created;
    });
  }

  async updateRole(
    actor: Actor,
    id: string,
    input: { name?: string; description?: string; sections?: string[] },
  ) {
    if (input.sections) this.assertSections(input.sections);
    const current = await this.db.staffRole.findUnique({ where: { id } });
    if (!current) throw new DomainError("NOT_FOUND");
    if (current.isSystem) throw new DomainError("FORBIDDEN");
    const updated = await runInTransaction(async (tx) => {
      const row = await tx.staffRole.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.sections ? { sections: [...new Set(input.sections)] } : {}),
        },
      });
      await this.audit.write(tx, actor, {
        action: "staff.role_update",
        entityType: "staff_role",
        entityId: id,
        before: { name: current.name, sections: current.sections },
        after: { name: row.name, sections: row.sections },
      });
      return row;
    });
    const holders = await this.db.member.findMany({
      where: { staffRoleId: id },
      select: { id: true },
    });
    await Promise.all(holders.map((m) => this.sessions.refreshMember(m.id)));
    return updated;
  }

  async deleteRole(actor: Actor, id: string) {
    const current = await this.db.staffRole.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    });
    if (!current) throw new DomainError("NOT_FOUND");
    if (current.isSystem) throw new DomainError("FORBIDDEN");
    if (current._count.members > 0) throw new DomainError("ROLE_IN_USE");
    await runInTransaction(async (tx) => {
      await tx.staffRole.delete({ where: { id } });
      await this.audit.write(tx, actor, {
        action: "staff.role_delete",
        entityType: "staff_role",
        entityId: id,
        before: { name: current.name },
      });
    });
  }

  async deactivateStaff(actor: Actor, memberId: string, reason: string) {
    if (memberId === actor.user.id) throw new DomainError("CANNOT_MODIFY_SELF");
    const member = await this.db.member.findFirst({
      where: { id: memberId, role: { not: "member" } },
    });
    if (!member) throw new DomainError("NOT_FOUND");
    if (member.role === "Admin") await this.assertAnotherAdmin(memberId);
    await runInTransaction(async (tx) => {
      await tx.member.update({
        where: { id: memberId },
        data: {
          status: "BLOCKED",
          statusReason: reason,
          statusChangedAt: new Date(),
          statusChangedBy: actor.user.id,
          sessionVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.write(tx, actor, {
        action: "staff.deactivate",
        entityType: "member",
        entityId: memberId,
        before: { status: member.status },
        after: { status: "BLOCKED" },
        reason,
      });
    });
    await this.sessions.revokeMember(memberId);
    return { id: memberId, status: "BLOCKED" as const };
  }

  // ------------------------------------------------------------------ audit and analytics

  async auditLogs(query: {
    entityType?: string;
    entityId?: string;
    actorId?: string;
    action?: string;
    requestId?: string;
    from?: string;
    to?: string;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor<{ id: string }>(query.cursor);
    const rows = await this.db.auditLog.findMany({
      where: {
        ...(query.entityType ? { entityType: query.entityType } : {}),
        ...(query.entityId ? { entityId: query.entityId } : {}),
        ...(query.actorId ? { actorMemberId: query.actorId } : {}),
        ...(query.action
          ? {
              action: query.action.endsWith(".")
                ? { startsWith: query.action }
                : query.action,
            }
          : {}),
        ...(query.requestId ? { requestId: query.requestId } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: istMidnight(query.from) } : {}),
                ...(query.to ? { lt: istMidnight(addDays(query.to, 1)) } : {}),
              },
            }
          : {}),
        ...(after ? { id: { lt: BigInt(after.id) } } : {}),
      },
      orderBy: { id: "desc" },
      take: query.limit + 1,
    });
    const actors = await this.db.member.findMany({
      where: {
        id: {
          in: rows.flatMap((row) =>
            row.actorMemberId ? [row.actorMemberId] : [],
          ),
        },
      },
      select: { id: true, firstName: true, username: true },
    });
    const names = new Map(
      actors.map((actor) => [actor.id, actor.firstName || actor.username]),
    );
    return toPage(
      rows,
      query.limit,
      (row) => ({
        ...row,
        id: row.id.toString(),
        actorName: row.actorMemberId
          ? (names.get(row.actorMemberId) ?? null)
          : null,
      }),
      (row) => ({ id: row.id.toString() }),
    );
  }

  async analytics(query: { metric: string; from: string; to: string }) {
    const fromTs = istMidnight(query.from);
    const toTs = istMidnight(addDays(query.to, 1));
    const live = await this.liveAnalyticsSeries(
      query.metric,
      query.from,
      query.to,
      fromTs,
      toTs,
    );
    if (live !== null) {
      return { metric: query.metric, series: live };
    }
    const rows = await this.db.dailyMetric.findMany({
      where: {
        metric: query.metric,
        day: { gte: new Date(query.from), lte: new Date(query.to) },
      },
      orderBy: [{ day: "asc" }, { dimension: "asc" }],
    });
    const series = rows.map((row) => ({
      day: row.day.toISOString().slice(0, 10),
      dimension: row.dimension || null,
      value: Number(row.value),
    }));
    const today = istDay();
    if (query.from <= today && today <= query.to) {
      const liveToday = await this.liveStockMetric(query.metric);
      if (liveToday !== null) {
        const filtered = series.filter((s) => s.day !== today);
        filtered.push({ day: today, dimension: null, value: liveToday });
        return { metric: query.metric, series: filtered };
      }
    }
    return { metric: query.metric, series };
  }

  private async liveStockMetric(metric: string): Promise<number | null> {
    const queries: Record<string, Prisma.Sql> = {
      mrr_paise: Prisma.sql`SELECT COALESCE(sum(p.price_paise / CASE p.interval WHEN 'MONTH' THEN 1 WHEN 'QUARTER' THEN 3 ELSE 12 END), 0)::bigint AS value FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.status = 'ACTIVE'`,
      active_subscriptions: Prisma.sql`SELECT count(*)::bigint AS value FROM subscriptions WHERE status = 'ACTIVE'`,
      credits_outstanding: Prisma.sql`SELECT COALESCE(sum(balance), 0)::bigint AS value FROM wallets`,
      live_listings: Prisma.sql`SELECT count(*)::bigint AS value FROM listings WHERE status = 'LIVE'`,
    };
    const sql = queries[metric];
    if (!sql) return null;
    const rows = await this.db.$queryRaw<{ value: bigint }[]>(sql);
    return Number(rows[0]?.value ?? 0);
  }

  private async liveAnalyticsSeries(
    metric: string,
    fromDay: string,
    toDay: string,
    from: Date,
    to: Date,
  ): Promise<
    { day: string; dimension: string | null; value: number }[] | null
  > {
    const queries: Record<string, Prisma.Sql> = {
      signups: Prisma.sql`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               COALESCE(account_type::text, 'STAFF') AS dimension,
               count(*)::bigint AS value
          FROM "Member"
         WHERE "createdAt" >= ${from}::timestamptz AT TIME ZONE 'UTC'
           AND "createdAt" < ${to}::timestamptz AT TIME ZONE 'UTC'
         GROUP BY 1, 2 ORDER BY 1, 2`,
      listings_created: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               type::text AS dimension,
               count(*)::bigint AS value
          FROM listings
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1, 2 ORDER BY 1, 2`,
      listings_published: Prisma.sql`
        SELECT to_char(published_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               type::text AS dimension,
               count(*)::bigint AS value
          FROM listings
         WHERE published_at >= ${from} AND published_at < ${to}
         GROUP BY 1, 2 ORDER BY 1, 2`,
      applications: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM applications
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      shortlists: Prisma.sql`
        SELECT to_char(shortlisted_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM applications
         WHERE shortlisted_at >= ${from} AND shortlisted_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      selections: Prisma.sql`
        SELECT to_char(selected_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM applications
         WHERE selected_at >= ${from} AND selected_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      applications_by_city: Prisma.sql`
        SELECT to_char(a.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               COALESCE(tp.city_id::text, 'unknown') AS dimension,
               count(*)::bigint AS value
          FROM applications a JOIN talent_profiles tp ON tp.id = a.talent_id
         WHERE a.created_at >= ${from} AND a.created_at < ${to}
         GROUP BY 1, 2 ORDER BY 1, 2`,
      selections_by_city: Prisma.sql`
        SELECT to_char(a.selected_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               COALESCE(tp.city_id::text, 'unknown') AS dimension,
               count(*)::bigint AS value
          FROM applications a JOIN talent_profiles tp ON tp.id = a.talent_id
         WHERE a.selected_at >= ${from} AND a.selected_at < ${to}
         GROUP BY 1, 2 ORDER BY 1, 2`,
      unlocks: Prisma.sql`
        SELECT to_char(unlocked_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               CASE WHEN application_id IS NULL THEN 'DIRECT' ELSE 'APPLICANT' END AS dimension,
               count(*)::bigint AS value
          FROM chat_threads
         WHERE unlocked_at >= ${from} AND unlocked_at < ${to}
         GROUP BY 1, 2 ORDER BY 1, 2`,
      refunds: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM credit_ledger
         WHERE reason = 'NO_REPLY_REFUND' AND created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      credits_sold: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               COALESCE(sum(delta), 0)::bigint AS value
          FROM credit_ledger
         WHERE reason IN ('PURCHASE', 'PLAN_GRANT') AND created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      revenue_paise: Prisma.sql`
        SELECT to_char(fulfilled_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               COALESCE(sum(total_paise), 0)::bigint AS value
          FROM orders
         WHERE status = 'PAID' AND fulfilled_at >= ${from} AND fulfilled_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      reports_opened: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM reports
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      reports_resolved: Prisma.sql`
        SELECT to_char(resolved_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM reports
         WHERE resolved_at >= ${from} AND resolved_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      verification_turnaround_minutes: Prisma.sql`
        SELECT to_char(reviewed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               COALESCE(avg(EXTRACT(EPOCH FROM (reviewed_at - submitted_at)) / 60), 0)::bigint AS value
          FROM company_verifications
         WHERE reviewed_at >= ${from} AND reviewed_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      active_members: Prisma.sql`
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               m.account_type::text AS dimension,
               count(DISTINCT d.member_id)::bigint AS value
          FROM member_activity_days d JOIN "Member" m ON m.id = d.member_id
         WHERE d.day >= ${fromDay}::date AND d.day <= ${toDay}::date AND m.account_type IS NOT NULL
         GROUP BY 1, 2 ORDER BY 1, 2`,
      active_by_client: Prisma.sql`
        SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
               d.client::text AS dimension,
               count(DISTINCT d.member_id)::bigint AS value
          FROM member_activity_days d JOIN "Member" m ON m.id = d.member_id
         WHERE d.day >= ${fromDay}::date AND d.day <= ${toDay}::date AND m.account_type IS NOT NULL
         GROUP BY 1, 2 ORDER BY 1, 2`,
      listing_views: Prisma.sql`
        SELECT to_char(day, 'YYYY-MM-DD') AS day,
               '' AS dimension,
               COALESCE(sum(views), 0)::bigint AS value
          FROM listing_view_days
         WHERE day >= ${fromDay}::date AND day <= ${toDay}::date
         GROUP BY 1 ORDER BY 1`,
      messages: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM chat_messages
         WHERE kind = 'TEXT' AND created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      invitations: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM invitations
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      negotiations: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM negotiations
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      support_opened: Prisma.sql`
        SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM support_threads
         WHERE created_at >= ${from} AND created_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      deletion_requests: Prisma.sql`
        SELECT to_char(requested_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               count(*)::bigint AS value
          FROM account_deletion_requests
         WHERE requested_at >= ${from} AND requested_at < ${to}
         GROUP BY 1 ORDER BY 1`,
      refunded_paise: Prisma.sql`
        SELECT to_char(issued_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
               '' AS dimension,
               COALESCE(sum(total_paise), 0)::bigint AS value
          FROM credit_notes
         WHERE issued_at >= ${from} AND issued_at < ${to}
         GROUP BY 1 ORDER BY 1`,
    };
    const sql = queries[metric];
    if (!sql) return null;
    const rows =
      await this.db.$queryRaw<
        { day: string; dimension: string; value: bigint }[]
      >(sql);
    return rows.map((row) => ({
      day: row.day,
      dimension: row.dimension || null,
      value: Number(row.value),
    }));
  }

  // ------------------------------------------------------------------ queues and documents

  async queueStats() {
    const names = Object.keys(QUEUES) as QueueName[];
    const stats = await Promise.all(
      names.map(async (name) => ({
        name,
        counts: await this.queues
          .queue(name)
          .getJobCounts("waiting", "active", "delayed", "failed", "completed"),
      })),
    );
    return stats;
  }

  async failedJobs(name: QueueName) {
    const jobs = await this.queues.queue(name).getFailed(0, 49);
    return jobs.map((job) => ({
      id: job.id,
      name: job.name,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      finishedOn: job.finishedOn ? new Date(job.finishedOn) : null,
    }));
  }

  async retryJob(actor: Actor, name: QueueName, jobId: string) {
    const job = await this.queues.queue(name).getJob(jobId);
    if (!job) throw new DomainError("NOT_FOUND");
    await job.retry("failed");
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "queue.retry",
        entityType: "job",
        entityId: `${name}:${jobId}`,
      }),
    );
    return { queue: name, jobId, retried: true };
  }

  /** 60-second document link for staff review; every view is audited. */
  async viewDocument(actor: Actor, mediaId: string) {
    const views = await this.media.viewsByIds(
      [mediaId],
      DOCUMENT_REVIEW_TTL_SECONDS,
      REVIEWABLE_MEDIA_KINDS,
    );
    const view = views.get(mediaId);
    if (!view) throw new DomainError("MEDIA_NOT_FOUND");
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: "documents.view",
        entityType: "media",
        entityId: mediaId,
      }),
    );
    return view;
  }
}
