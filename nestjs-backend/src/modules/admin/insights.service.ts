/**
 * Leadership insights (analytics.read): engagement, retention, funnels,
 * marketplace health, revenue, feature adoption and operations. Read-only
 * aggregates over the live tables, cached for 5 minutes per view and period.
 * Days are IST; money is integer paise. "Net" revenue excludes GST.
 */
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { CacheService } from "../../core/cache/cache.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import {
  addDays,
  cohortTable,
  funnel,
  istDay,
  istMidnight,
  rate,
  stickiness,
  weekStart,
} from "./insights.rules";

export const INSIGHT_VIEWS = [
  "engagement",
  "retention",
  "funnels",
  "marketplace",
  "revenue",
  "adoption",
  "operations",
] as const;
export type InsightView = (typeof INSIGHT_VIEWS)[number];

const CACHE_SECONDS = 300;
const COHORT_WEEKS = 12;

interface Period {
  days: number;
  today: string;
  fromDay: string;
  from: Date;
  prevFrom: Date;
}

const period = (days: number): Period => {
  const today = istDay();
  const fromDay = addDays(today, -(days - 1));
  return {
    days,
    today,
    fromDay,
    from: istMidnight(fromDay),
    prevFrom: istMidnight(addDays(fromDay, -days)),
  };
};

/** Member.createdAt is timestamp (UTC) without time zone, which is how Prisma sends dates. */
const since = (at: Date) => Prisma.sql`${at}::timestamp`;

type Audience = "TALENT" | "COMPANY" | "BOTH";

/**
 * Features and who used them when. `id` is a talent id, a company id or (BOTH)
 * a member id; `at` is when the feature was used.
 */
const FEATURES: { key: string; audience: Audience; source: Prisma.Sql }[] = [
  {
    key: "apply",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, created_at AS at FROM applications`,
  },
  {
    key: "audition_video",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, created_at AS at FROM audition_videos`,
  },
  {
    key: "negotiation",
    audience: "TALENT",
    source: Prisma.sql`SELECT a.talent_id AS id, n.created_at AS at FROM negotiations n JOIN applications a ON a.id = n.application_id`,
  },
  {
    key: "chat_reply",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, first_talent_reply_at AS at FROM chat_threads WHERE first_talent_reply_at IS NOT NULL`,
  },
  {
    key: "invitation_answer",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, responded_at AS at FROM invitations WHERE responded_at IS NOT NULL AND status IN ('ACCEPTED', 'DECLINED')`,
  },
  {
    key: "identity_verification",
    audience: "TALENT",
    source: Prisma.sql`SELECT tp.id, k.created_at AS at FROM kyc_submissions k JOIN talent_profiles tp ON tp.member_id = k.member_id`,
  },
  {
    key: "social_account",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, created_at AS at FROM social_accounts`,
  },
  {
    key: "portfolio_media",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, created_at AS at FROM talent_media`,
  },
  {
    key: "portfolio_link",
    audience: "TALENT",
    source: Prisma.sql`SELECT talent_id AS id, created_at AS at FROM talent_links`,
  },
  {
    key: "brand_collab_post",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, submitted_at AS at FROM listings WHERE type = 'COLLAB' AND submitted_at IS NOT NULL`,
  },
  {
    key: "casting_call_post",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, submitted_at AS at FROM listings WHERE type = 'CASTING' AND submitted_at IS NOT NULL`,
  },
  {
    key: "review_applicants",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, reviewed_at AS at FROM applications WHERE reviewed_at IS NOT NULL`,
  },
  {
    key: "shortlist",
    audience: "COMPANY",
    source: Prisma.sql`SELECT s.company_id AS id, i.created_at AS at FROM shortlist_items i JOIN shortlists s ON s.id = i.shortlist_id`,
  },
  {
    key: "chat_unlock",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, unlocked_at AS at FROM chat_threads`,
  },
  {
    key: "invite_talent",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, created_at AS at FROM invitations`,
  },
  {
    key: "agreed_terms",
    audience: "COMPANY",
    source: Prisma.sql`SELECT t.company_id AS id, g.created_at AS at FROM agreed_terms g JOIN chat_threads t ON t.id = g.thread_id`,
  },
  {
    key: "promotion",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, fulfilled_at AS at FROM orders WHERE kind IN ('PROMOTION', 'FEATURED_LISTING') AND fulfilled_at IS NOT NULL`,
  },
  {
    key: "credit_pack",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, fulfilled_at AS at FROM orders WHERE kind = 'CREDIT_PACK' AND fulfilled_at IS NOT NULL`,
  },
  {
    key: "subscription",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, fulfilled_at AS at FROM orders WHERE kind = 'PLAN_PERIOD' AND fulfilled_at IS NOT NULL`,
  },
  {
    key: "team_invite",
    audience: "COMPANY",
    source: Prisma.sql`SELECT company_id AS id, created_at AS at FROM company_invites`,
  },
  {
    key: "support",
    audience: "BOTH",
    source: Prisma.sql`SELECT member_id AS id, created_at AS at FROM support_threads`,
  },
  {
    key: "report",
    audience: "BOTH",
    source: Prisma.sql`SELECT reporter_member_id AS id, created_at AS at FROM reports WHERE reporter_member_id IS NOT NULL`,
  },
  {
    key: "block",
    audience: "BOTH",
    source: Prisma.sql`SELECT blocker_member_id AS id, created_at AS at FROM blocks`,
  },
  {
    key: "app_device",
    audience: "BOTH",
    source: Prisma.sql`SELECT member_id AS id, last_active_at AS at FROM devices WHERE revoked_at IS NULL`,
  },
  {
    key: "push_enabled",
    audience: "BOTH",
    source: Prisma.sql`SELECT member_id AS id, last_active_at AS at FROM devices WHERE revoked_at IS NULL AND push_token IS NOT NULL`,
  },
];

/** Aggregates without GROUP BY return exactly one row. */
const one = <T>(rows: T[]): T => {
  const [row] = rows;
  if (!row) throw new Error("Aggregate query returned no row");
  return row;
};

const round1 = (value: number | null) =>
  value === null ? null : Math.round(value * 10) / 10;

@Injectable()
export class InsightsService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
  ) {}

  view(name: InsightView, days: number) {
    return this.cache.getOrSet(
      `admin:insights:${name}:${days}`,
      CACHE_SECONDS,
      async () => ({
        generatedAt: new Date().toISOString(),
        days,
        ...(await this[name](period(days))),
      }),
    );
  }

  /** First day with activity data; earlier periods cannot be measured. */
  private async trackingSince(): Promise<string | null> {
    const row = await this.db.memberActivityDay.findFirst({
      orderBy: { day: "asc" },
      select: { day: true },
    });
    return row ? row.day.toISOString().slice(0, 10) : null;
  }

  // ------------------------------------------------------------------ engagement

  async engagement(p: Period) {
    const [trackingSince, actives, daily, clients, dormancy, versions] =
      await Promise.all([
        this.trackingSince(),
        this.db.$queryRaw<
          {
            audience: string | null;
            dau: number;
            wau: number;
            wau_prev: number;
            mau: number;
            mau_prev: number;
            lapsed: number;
          }[]
        >`WITH d AS (
            SELECT a.member_id, m.account_type::text AS audience,
                   bool_or(day = ${p.today}::date) AS d0,
                   bool_or(day > ${p.today}::date - 7) AS w0,
                   bool_or(day > ${p.today}::date - 14 AND day <= ${p.today}::date - 7) AS w1,
                   bool_or(day > ${p.today}::date - 30) AS m0,
                   bool_or(day <= ${p.today}::date - 30) AS m1
              FROM member_activity_days a JOIN "Member" m ON m.id = a.member_id
             WHERE m.account_type IS NOT NULL AND a.day > ${p.today}::date - 60
             GROUP BY a.member_id, m.account_type)
          SELECT audience,
                 count(*) FILTER (WHERE d0)::int AS dau,
                 count(*) FILTER (WHERE w0)::int AS wau,
                 count(*) FILTER (WHERE w1)::int AS wau_prev,
                 count(*) FILTER (WHERE m0)::int AS mau,
                 count(*) FILTER (WHERE m1)::int AS mau_prev,
                 count(*) FILTER (WHERE m1 AND NOT m0)::int AS lapsed
            FROM d GROUP BY GROUPING SETS ((audience), ())`,
        this.db.$queryRaw<{ day: string; talent: number; company: number }[]>`
          SELECT a.day::text,
                 count(DISTINCT a.member_id) FILTER (WHERE m.account_type = 'TALENT')::int AS talent,
                 count(DISTINCT a.member_id) FILTER (WHERE m.account_type = 'COMPANY')::int AS company
            FROM member_activity_days a JOIN "Member" m ON m.id = a.member_id
           WHERE m.account_type IS NOT NULL
             AND a.day > ${p.today}::date - ${Math.max(p.days, 31)}::int
           GROUP BY a.day ORDER BY a.day`,
        this.db.$queryRaw<{ client: string; members: number }[]>`
          SELECT a.client::text, count(DISTINCT a.member_id)::int AS members
            FROM member_activity_days a JOIN "Member" m ON m.id = a.member_id
           WHERE m.account_type IS NOT NULL AND a.day >= ${p.fromDay}::date
           GROUP BY a.client ORDER BY 2 DESC`,
        this.db.$queryRaw<
          {
            audience: string;
            d7: number;
            d30: number;
            d90: number;
            older: number;
            never: number;
          }[]
        >`SELECT account_type::text AS audience,
                 count(*) FILTER (WHERE last_seen_at >= now() - interval '7 days')::int AS d7,
                 count(*) FILTER (WHERE last_seen_at < now() - interval '7 days' AND last_seen_at >= now() - interval '30 days')::int AS d30,
                 count(*) FILTER (WHERE last_seen_at < now() - interval '30 days' AND last_seen_at >= now() - interval '90 days')::int AS d90,
                 count(*) FILTER (WHERE last_seen_at < now() - interval '90 days')::int AS older,
                 count(*) FILTER (WHERE last_seen_at IS NULL)::int AS never
            FROM "Member"
           WHERE account_type IS NOT NULL AND status NOT IN ('DELETED', 'BLOCKED')
           GROUP BY account_type ORDER BY 1 DESC`,
        this.db.$queryRaw<
          { platform: string; version: string; devices: number; push: number }[]
        >`SELECT platform::text, COALESCE(app_version, 'unknown') AS version,
                 count(*)::int AS devices, count(push_token)::int AS push
            FROM devices
           WHERE revoked_at IS NULL AND last_active_at >= now() - interval '30 days'
           GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 12`,
      ]);
    const complete = daily.filter(
      (row) => row.day < p.today && row.day >= addDays(p.today, -30),
    );
    const of = (audience: string | null) => {
      const row = actives.find((a) => a.audience === audience);
      const values = complete.map((d) =>
        audience === "TALENT"
          ? d.talent
          : audience === "COMPANY"
            ? d.company
            : d.talent + d.company,
      );
      return {
        dau: row?.dau ?? 0,
        wau: row?.wau ?? 0,
        wauPrevious: row?.wau_prev ?? 0,
        mau: row?.mau ?? 0,
        mauPrevious: row?.mau_prev ?? 0,
        /** Active 31-60 days ago and not since. */
        lapsed: row?.lapsed ?? 0,
        ...stickiness(values, row?.mau ?? 0),
      };
    };
    return {
      trackingSince,
      all: of(null),
      talent: of("TALENT"),
      company: of("COMPANY"),
      daily: daily.filter((row) => row.day >= p.fromDay),
      clients,
      lastSeen: dormancy,
      devices: versions,
    };
  }

  // ------------------------------------------------------------------ retention

  /** Always the last 12 weekly cohorts; the period filter does not apply. */
  async retention(p: Period) {
    const start = addDays(weekStart(p.today), -7 * (COHORT_WEEKS - 1));
    const cohort = Prisma.sql`date_trunc('week', m."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date`;
    const [trackingSince, sizes, active] = await Promise.all([
      this.trackingSince(),
      this.db.$queryRaw<{ audience: string; cohort: string; size: number }[]>`
        SELECT m.account_type::text AS audience, (${cohort})::text AS cohort, count(*)::int AS size
          FROM "Member" m
         WHERE m.account_type IS NOT NULL AND m."createdAt" >= ${since(istMidnight(start))}
         GROUP BY 1, 2`,
      this.db.$queryRaw<
        { audience: string; cohort: string; week: string; members: number }[]
      >`SELECT m.account_type::text AS audience, (${cohort})::text AS cohort,
               date_trunc('week', a.day)::date::text AS week, count(DISTINCT m.id)::int AS members
          FROM "Member" m JOIN member_activity_days a ON a.member_id = m.id
         WHERE m.account_type IS NOT NULL AND m."createdAt" >= ${since(istMidnight(start))}
         GROUP BY 1, 2, 3`,
    ]);
    const table = (audience: Audience) =>
      cohortTable({
        sizes: sizes.filter((r) => r.audience === audience),
        active: active.filter((r) => r.audience === audience),
        today: p.today,
        trackingSince,
        weeks: COHORT_WEEKS,
      });
    return {
      trackingSince,
      weeks: COHORT_WEEKS,
      talent: table("TALENT"),
      company: table("COMPANY"),
    };
  }

  // ------------------------------------------------------------------ funnels

  /** Members who signed up in the period, and how far each has come since. */
  async funnels(p: Period) {
    const [talentRows, companyRows, stuck, otp] = await Promise.all([
      this.db.$queryRaw<Record<string, number>[]>`
        SELECT count(*)::int AS signed_up,
               count(*) FILTER (WHERE m.onboarding_step = 'DONE')::int AS onboarded,
               count(*) FILTER (WHERE tp.kyc_status = 'APPROVED')::int AS verified,
               count(*) FILTER (WHERE a.n > 0)::int AS applied,
               count(*) FILTER (WHERE a.shortlisted)::int AS shortlisted,
               count(*) FILTER (WHERE a.selected)::int AS selected
          FROM "Member" m
          JOIN talent_profiles tp ON tp.member_id = m.id
          LEFT JOIN LATERAL (
            SELECT count(*) AS n,
                   bool_or(shortlisted_at IS NOT NULL OR selected_at IS NOT NULL) AS shortlisted,
                   bool_or(selected_at IS NOT NULL) AS selected
              FROM applications WHERE talent_id = tp.id) a ON true
         WHERE m."createdAt" >= ${since(p.from)}`,
      this.db.$queryRaw<Record<string, number>[]>`
        SELECT count(*)::int AS signed_up,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM company_verifications v WHERE v.company_id = c.id))::int AS verification_submitted,
               count(*) FILTER (WHERE c.verification_status = 'VERIFIED')::int AS verified,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM listings l WHERE l.company_id = c.id AND l.submitted_at IS NOT NULL))::int AS post_submitted,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM listings l WHERE l.company_id = c.id AND l.published_at IS NOT NULL))::int AS post_live,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM chat_threads t WHERE t.company_id = c.id))::int AS chat_unlocked,
               count(*) FILTER (WHERE EXISTS (SELECT 1 FROM orders o WHERE o.company_id = c.id AND o.fulfilled_at IS NOT NULL))::int AS paid
          FROM "Member" m JOIN company_profiles c ON c.member_id = m.id
         WHERE m."createdAt" >= ${since(p.from)}`,
      this.db.$queryRaw<
        { audience: string; step: string; members: number; stuck: number }[]
      >`SELECT account_type::text AS audience, onboarding_step::text AS step, count(*)::int AS members,
               count(*) FILTER (WHERE "createdAt" < ${since(new Date(Date.now() - 7 * 86_400_000))})::int AS stuck
          FROM "Member"
         WHERE account_type IS NOT NULL AND onboarding_step <> 'DONE' AND status = 'ACTIVE'
         GROUP BY 1, 2 ORDER BY 1 DESC, 3 DESC`,
      this.db.dailyMetric.groupBy({
        by: ["metric"],
        where: {
          metric: { in: ["otp_requested", "otp_verified", "otp_failed"] },
          day: { gte: new Date(p.fromDay) },
        },
        _sum: { value: true },
      }),
    ]);
    const steps = (row: Record<string, number>) =>
      funnel(Object.entries(row).map(([key, value]) => [key, value]));
    const codes = (metric: string) =>
      Number(otp.find((row) => row.metric === metric)?._sum.value ?? 0);
    return {
      talent: steps(one(talentRows)),
      company: steps(one(companyRows)),
      /** Accounts that have not finished onboarding; stuck = more than 7 days. */
      unfinished: stuck,
      otp: {
        requested: codes("otp_requested"),
        verified: codes("otp_verified"),
        failed: codes("otp_failed"),
        successRate: rate(codes("otp_verified"), codes("otp_requested")),
      },
    };
  }

  // ------------------------------------------------------------------ marketplace

  async marketplace(p: Period) {
    const [posts, views, stale, response, chat, invitations, deals, supply] =
      await Promise.all([
        this.db.$queryRaw<
          {
            type: string;
            published: number;
            with_applicants: number;
            filled: number;
            applications: number;
            hours_to_first: number | null;
          }[]
        >`WITH l AS (SELECT id, type, published_at FROM listings WHERE published_at >= ${p.from}::timestamptz),
               a AS (SELECT listing_id, count(*) AS n, min(created_at) AS first_at, bool_or(selected_at IS NOT NULL) AS filled
                       FROM applications WHERE listing_id IN (SELECT id FROM l) GROUP BY listing_id)
          SELECT l.type::text, count(*)::int AS published,
                 count(a.n)::int AS with_applicants,
                 count(*) FILTER (WHERE a.filled)::int AS filled,
                 COALESCE(sum(a.n), 0)::int AS applications,
                 percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM a.first_at - l.published_at) / 3600)
                   FILTER (WHERE a.first_at >= l.published_at)::float8 AS hours_to_first
            FROM l LEFT JOIN a ON a.listing_id = l.id GROUP BY l.type ORDER BY 1`,
        this.db.$queryRaw<{ views: number }[]>`
          SELECT COALESCE(sum(views), 0)::int AS views FROM listing_view_days WHERE day >= ${p.fromDay}::date`,
        this.db.$queryRaw<
          { id: string; title: string; company: string; published_at: Date }[]
        >`SELECT l.id, l.title, c.company_name AS company, l.published_at
            FROM listings l JOIN company_profiles c ON c.id = l.company_id
           WHERE l.status = 'LIVE' AND l.published_at < now() - interval '7 days'
             AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.listing_id = l.id)
           ORDER BY l.published_at LIMIT 10`,
        this.db.$queryRaw<
          {
            applications: number;
            opened: number;
            decided: number;
            selected: number;
            withdrawn: number;
            hours_to_open: number | null;
          }[]
        >`SELECT count(*)::int AS applications, count(reviewed_at)::int AS opened,
                 count(*) FILTER (WHERE shortlisted_at IS NOT NULL OR selected_at IS NOT NULL OR declined_at IS NOT NULL)::int AS decided,
                 count(selected_at)::int AS selected, count(withdrawn_at)::int AS withdrawn,
                 percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM reviewed_at - created_at) / 3600)::float8 AS hours_to_open
            FROM applications WHERE created_at >= ${p.from}::timestamptz`,
        this.db.$queryRaw<
          {
            unlocked: number;
            replied: number;
            refunded: number;
            flagged: number;
            hours_to_reply: number | null;
          }[]
        >`SELECT count(*)::int AS unlocked, count(first_talent_reply_at)::int AS replied,
                 count(*) FILTER (WHERE refund_status = 'REFUNDED')::int AS refunded,
                 count(contact_flagged_at)::int AS flagged,
                 percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM first_talent_reply_at - unlocked_at) / 3600)::float8 AS hours_to_reply
            FROM chat_threads WHERE unlocked_at >= ${p.from}::timestamptz`,
        this.db.$queryRaw<{ status: string; count: number }[]>`
          SELECT status::text, count(*)::int AS count FROM invitations
           WHERE created_at >= ${p.from}::timestamptz GROUP BY 1 ORDER BY 2 DESC`,
        this.db.$queryRaw<
          {
            confirmed: number;
            value: number;
            value_prev: number;
            negotiations: number;
            negotiations_accepted: number;
          }[]
        >`SELECT
            (SELECT count(*) FROM agreed_terms WHERE status = 'CONFIRMED' AND confirmed_at >= ${p.from}::timestamptz)::int AS confirmed,
            (SELECT COALESCE(sum(amount_paise), 0) FROM agreed_terms WHERE status = 'CONFIRMED' AND confirmed_at >= ${p.from}::timestamptz)::float8 AS value,
            (SELECT COALESCE(sum(amount_paise), 0) FROM agreed_terms WHERE status = 'CONFIRMED' AND confirmed_at >= ${p.prevFrom}::timestamptz AND confirmed_at < ${p.from}::timestamptz)::float8 AS value_prev,
            (SELECT count(*) FROM negotiations WHERE created_at >= ${p.from}::timestamptz)::int AS negotiations,
            (SELECT count(*) FROM negotiations WHERE created_at >= ${p.from}::timestamptz AND status = 'ACCEPTED')::int AS negotiations_accepted`,
        this.db.$queryRaw<
          {
            code: string;
            talent: number;
            posts: number;
            applications: number;
          }[]
        >`WITH t AS (SELECT code, count(*) AS n FROM talent_profiles tp JOIN "Member" m ON m.id = tp.member_id, unnest(tp.category_codes) AS code
                      WHERE tp.visibility = 'VISIBLE' AND m.status = 'ACTIVE' GROUP BY code),
               l AS (SELECT code, count(*) AS n FROM listings, unnest(category_codes) AS code WHERE status = 'LIVE' GROUP BY code),
               a AS (SELECT code, count(*) AS n FROM applications ap JOIN listings li ON li.id = ap.listing_id, unnest(li.category_codes) AS code
                      WHERE ap.created_at >= ${p.from}::timestamptz GROUP BY code)
          SELECT COALESCE(t.code, l.code, a.code) AS code, COALESCE(t.n, 0)::int AS talent,
                 COALESCE(l.n, 0)::int AS posts, COALESCE(a.n, 0)::int AS applications
            FROM t FULL JOIN l ON l.code = t.code FULL JOIN a ON a.code = COALESCE(t.code, l.code)
           ORDER BY 3 DESC, 2 DESC LIMIT 15`,
      ]);
    const r = one(response);
    const c = one(chat);
    const d = one(deals);
    const invited = invitations.reduce((sum, row) => sum + row.count, 0);
    const accepted =
      invitations.find((row) => row.status === "ACCEPTED")?.count ?? 0;
    return {
      posts: posts.map((row) => ({
        type: row.type,
        published: row.published,
        withApplicants: row.with_applicants,
        withApplicantsRate: rate(row.with_applicants, row.published),
        filled: row.filled,
        fillRate: rate(row.filled, row.published),
        applicationsPerPost: row.published
          ? round1(row.applications / row.published)
          : 0,
        medianHoursToFirstApplicant: round1(row.hours_to_first),
      })),
      views: one(views).views,
      staleLivePosts: stale.map((row) => ({
        id: row.id,
        title: row.title,
        company: row.company,
        publishedAt: row.published_at,
      })),
      applications: {
        total: r.applications,
        opened: r.opened,
        openedRate: rate(r.opened, r.applications),
        decidedRate: rate(r.decided, r.applications),
        selectedRate: rate(r.selected, r.applications),
        withdrawnRate: rate(r.withdrawn, r.applications),
        medianHoursToOpen: round1(r.hours_to_open),
      },
      chat: {
        unlocked: c.unlocked,
        replyRate: rate(c.replied, c.unlocked),
        refundRate: rate(c.refunded, c.unlocked),
        contactFlagged: c.flagged,
        medianHoursToReply: round1(c.hours_to_reply),
      },
      invitations: {
        sent: invited,
        acceptRate: rate(accepted, invited),
        byStatus: invitations,
      },
      deals: {
        confirmed: d.confirmed,
        valuePaise: d.value,
        previousValuePaise: d.value_prev,
        negotiations: d.negotiations,
        negotiationAcceptRate: rate(d.negotiations_accepted, d.negotiations),
      },
      /** Visible talent against live posts per category. */
      categories: supply,
    };
  }

  // ------------------------------------------------------------------ revenue

  async revenue(p: Period) {
    const window = Prisma.sql`fulfilled_at >= ${p.from}::timestamptz`;
    const [
      totals,
      kinds,
      outcomes,
      subscriptions,
      payers,
      credits,
      top,
      failures,
    ] = await Promise.all([
      this.db.$queryRaw<
        {
          gross: number;
          net: number;
          net_prev: number;
          refunded: number;
          refunded_prev: number;
        }[]
      >`SELECT
          (SELECT COALESCE(sum(total_paise), 0) FROM orders WHERE ${window})::float8 AS gross,
          (SELECT COALESCE(sum(taxable_paise), 0) FROM orders WHERE ${window})::float8 AS net,
          (SELECT COALESCE(sum(taxable_paise), 0) FROM orders WHERE fulfilled_at >= ${p.prevFrom}::timestamptz AND fulfilled_at < ${p.from}::timestamptz)::float8 AS net_prev,
          (SELECT COALESCE(sum(taxable_paise), 0) FROM credit_notes WHERE issued_at >= ${p.from}::timestamptz)::float8 AS refunded,
          (SELECT COALESCE(sum(taxable_paise), 0) FROM credit_notes WHERE issued_at >= ${p.prevFrom}::timestamptz AND issued_at < ${p.from}::timestamptz)::float8 AS refunded_prev`,
      this.db.$queryRaw<
        { kind: string; channel: string; orders: number; net: number }[]
      >`SELECT kind::text, channel::text, count(*)::int AS orders, sum(taxable_paise)::float8 AS net
          FROM orders WHERE ${window} GROUP BY 1, 2 ORDER BY 4 DESC`,
      this.db.$queryRaw<{ paid: number; failed: number; abandoned: number }[]>`
        SELECT count(*) FILTER (WHERE status IN ('PAID', 'REFUNDED'))::int AS paid,
               count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
               count(*) FILTER (WHERE status = 'CREATED' AND created_at < now() - interval '30 minutes')::int AS abandoned
          FROM orders WHERE created_at >= ${p.from}::timestamptz`,
      this.db.$queryRaw<
        {
          active: number;
          past_due: number;
          cancelling: number;
          mrr: number;
          started: number;
          ended: number;
        }[]
      >`SELECT count(*) FILTER (WHERE s.status = 'ACTIVE')::int AS active,
               count(*) FILTER (WHERE s.status = 'PAST_DUE')::int AS past_due,
               count(*) FILTER (WHERE s.status IN ('ACTIVE', 'PAST_DUE') AND s.cancel_at_period_end)::int AS cancelling,
               COALESCE(sum(pl.price_paise / CASE pl.interval WHEN 'MONTH' THEN 1 WHEN 'QUARTER' THEN 3 ELSE 12 END)
                 FILTER (WHERE s.status = 'ACTIVE'), 0)::float8 AS mrr,
               count(*) FILTER (WHERE s.created_at >= ${p.from}::timestamptz AND s.current_period_start IS NOT NULL)::int AS started,
               count(*) FILTER (WHERE s.status IN ('CANCELLED', 'EXPIRED') AND s.updated_at >= ${p.from}::timestamptz AND s.current_period_start IS NOT NULL)::int AS ended
          FROM subscriptions s JOIN plans pl ON pl.id = s.plan_id`,
      this.db.$queryRaw<
        { payers: number; first_time: number; verified: number; ever: number }[]
      >`WITH f AS (SELECT company_id, min(fulfilled_at) AS first_at, max(fulfilled_at) AS last_at FROM orders WHERE fulfilled_at IS NOT NULL GROUP BY company_id)
        SELECT count(*) FILTER (WHERE last_at >= ${p.from}::timestamptz)::int AS payers,
               count(*) FILTER (WHERE first_at >= ${p.from}::timestamptz)::int AS first_time,
               (SELECT count(*) FROM company_profiles WHERE verification_status = 'VERIFIED')::int AS verified,
               (SELECT count(*) FROM company_profiles c JOIN f ON f.company_id = c.id WHERE c.verification_status = 'VERIFIED')::int AS ever
          FROM f`,
      this.db.$queryRaw<{ reason: string; credits: number }[]>`
        SELECT reason::text, sum(delta)::int AS credits FROM credit_ledger
         WHERE created_at >= ${p.from}::timestamptz GROUP BY 1 ORDER BY abs(sum(delta)) DESC`,
      this.db.$queryRaw<
        {
          member_id: string;
          company: string;
          net: number;
          orders: number;
          balance: number;
          last_at: Date;
        }[]
      >`SELECT c.member_id, c.company_name AS company, sum(o.taxable_paise)::float8 AS net, count(*)::int AS orders,
               COALESCE(max(w.balance), 0)::int AS balance, max(o.fulfilled_at) AS last_at
          FROM orders o JOIN company_profiles c ON c.id = o.company_id LEFT JOIN wallets w ON w.company_id = c.id
         WHERE o.fulfilled_at >= ${p.from}::timestamptz GROUP BY c.member_id, c.company_name ORDER BY 3 DESC LIMIT 10`,
      this.db.$queryRaw<{ reason: string; orders: number }[]>`
        SELECT COALESCE(NULLIF(failure_reason, ''), 'No reason given') AS reason, count(*)::int AS orders
          FROM orders WHERE status = 'FAILED' AND created_at >= ${p.from}::timestamptz GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
    ]);
    const t = one(totals);
    const o = one(outcomes);
    const s = one(subscriptions);
    const pay = one(payers);
    const outstanding = await this.db.wallet.aggregate({
      _sum: { balance: true },
    });
    const attempts = o.paid + o.failed + o.abandoned;
    return {
      grossPaise: t.gross,
      netPaise: t.net - t.refunded,
      previousNetPaise: t.net_prev - t.refunded_prev,
      refundedPaise: t.refunded,
      refundRate: rate(t.refunded, t.net),
      byKind: kinds,
      checkout: {
        ...o,
        attempts,
        successRate: rate(o.paid, attempts),
        failureReasons: failures,
      },
      subscriptions: {
        active: s.active,
        pastDue: s.past_due,
        cancelling: s.cancelling,
        started: s.started,
        ended: s.ended,
        mrrPaise: s.mrr,
        /** Ended in the period against those active when it began. */
        churnRate: rate(s.ended, s.active + s.past_due + s.ended - s.started),
      },
      customers: {
        payers: pay.payers,
        firstTime: pay.first_time,
        repeat: pay.payers - pay.first_time,
        netPerPayerPaise: pay.payers
          ? Math.round((t.net - t.refunded) / pay.payers)
          : null,
        /** Share of verified companies that have ever paid. */
        paidConversion: rate(pay.ever, pay.verified),
      },
      credits: {
        /** Sold or granted, not yet spent: service still owed to companies. */
        outstanding: outstanding._sum.balance ?? 0,
        byReason: credits,
      },
      topCompanies: top.map((row) => ({
        memberId: row.member_id,
        company: row.company,
        netPaise: row.net,
        orders: row.orders,
        creditBalance: row.balance,
        lastPaidAt: row.last_at,
      })),
    };
  }

  // ------------------------------------------------------------------ adoption

  async adoption(p: Period) {
    const parts = FEATURES.map(
      (f) => Prisma.sql`SELECT ${f.key}::text AS feature,
        count(DISTINCT id) FILTER (WHERE at >= ${p.from}::timestamptz)::int AS users,
        count(DISTINCT id) FILTER (WHERE at < ${p.from}::timestamptz)::int AS previous
        FROM (${f.source}) u WHERE at >= ${p.prevFrom}::timestamptz`,
    );
    const [usage, base] = await Promise.all([
      this.db.$queryRaw<{ feature: string; users: number; previous: number }[]>(
        Prisma.join(parts, " UNION ALL "),
      ),
      this.db.$queryRaw<{ talent: number; company: number; both: number }[]>`
        SELECT count(tp.id)::int AS talent, count(DISTINCT cm.company_id)::int AS company, count(*)::int AS both
          FROM "Member" m
          LEFT JOIN talent_profiles tp ON tp.member_id = m.id
          LEFT JOIN company_members cm ON cm.member_id = m.id
         WHERE m.account_type IS NOT NULL AND m.status <> 'DELETED' AND m.last_seen_at >= ${p.from}::timestamptz`,
    ]);
    const b = one(base);
    const baseOf = { TALENT: b.talent, COMPANY: b.company, BOTH: b.both };
    return {
      base: baseOf,
      features: FEATURES.map((f) => {
        const row = usage.find((u) => u.feature === f.key);
        const users = row?.users ?? 0;
        return {
          key: f.key,
          audience: f.audience,
          users,
          previous: row?.previous ?? 0,
          // A user can act without being "seen" (e.g. a job); never report over 100 %.
          adoption: rate(users, Math.max(users, baseOf[f.audience])),
        };
      }),
    };
  }

  // ------------------------------------------------------------------ operations

  async operations(p: Period) {
    const [queues, support, staff, safety, reportMix] = await Promise.all([
      this.db.$queryRaw<
        {
          queue: string;
          closed: number;
          rejected: number;
          on_time: number;
          median_hours: number | null;
          p90_hours: number | null;
          backlog: number;
          oldest_hours: number | null;
        }[]
      >`WITH q AS (
          SELECT 'companies' AS queue, submitted_at AS opened, reviewed_at AS closed, status = 'UNDER_REVIEW' AS pending, status = 'REJECTED' AS rejected FROM company_verifications
          UNION ALL SELECT 'kyc', created_at, reviewed_at, status = 'PENDING', status = 'REJECTED' FROM kyc_submissions
          UNION ALL SELECT 'minors', consented_at, reviewed_at, status = 'PENDING' AND archived_at IS NULL, status = 'REJECTED' FROM guardian_consents
          UNION ALL SELECT 'representatives', submitted_at, reviewed_at, status = 'PENDING', status = 'REJECTED' FROM company_representative_ids
          UNION ALL SELECT 'posts', submitted_at, published_at, status = 'UNDER_REVIEW', false FROM listings WHERE submitted_at IS NOT NULL
          UNION ALL SELECT 'reports', created_at, resolved_at, status <> 'RESOLVED', resolution = 'DISMISSED' FROM reports
          UNION ALL SELECT 'support', created_at, resolved_at, status = 'OPEN', false FROM support_threads),
        h AS (SELECT *, EXTRACT(EPOCH FROM closed - opened) / 3600 AS hours FROM q)
        SELECT queue,
               count(*) FILTER (WHERE done)::int AS closed,
               count(*) FILTER (WHERE done AND rejected)::int AS rejected,
               count(*) FILTER (WHERE done AND hours <= 24)::int AS on_time,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY hours) FILTER (WHERE done)::float8 AS median_hours,
               percentile_cont(0.9) WITHIN GROUP (ORDER BY hours) FILTER (WHERE done)::float8 AS p90_hours,
               count(*) FILTER (WHERE pending)::int AS backlog,
               (EXTRACT(EPOCH FROM now() - min(opened) FILTER (WHERE pending)) / 3600)::float8 AS oldest_hours
          FROM (SELECT *, closed >= ${p.from}::timestamptz AND hours >= 0 AS done FROM h) x
         GROUP BY queue`,
      this.db.$queryRaw<
        {
          opened: number;
          answered: number;
          first_reply_hours: number | null;
        }[]
      >`SELECT count(*)::int AS opened, count(r.at)::int AS answered,
               percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM r.at - t.created_at) / 3600)::float8 AS first_reply_hours
          FROM support_threads t
          LEFT JOIN LATERAL (SELECT min(created_at) AS at FROM support_messages WHERE thread_id = t.id AND from_staff) r ON true
         WHERE t.created_at >= ${p.from}::timestamptz`,
      this.db.$queryRaw<
        {
          id: string;
          name: string;
          role: string;
          decisions: number;
          support: number;
          views: number;
          changes: number;
          last_at: Date;
        }[]
      >`SELECT m.id, COALESCE(NULLIF(m."firstName", ''), m.username) AS name, COALESCE(sr.name, m.role::text) AS role,
               count(*) FILTER (WHERE a.action LIKE 'verification.%' OR a.action IN ('listing.approve', 'listing.reject', 'listing.remove', 'report.resolve') OR a.action LIKE 'member.%')::int AS decisions,
               count(*) FILTER (WHERE a.action LIKE 'support.%' AND a.action <> 'support.read')::int AS support,
               count(*) FILTER (WHERE a.action LIKE '%.read' OR a.action LIKE '%.view')::int AS views,
               count(*) FILTER (WHERE a.action ~ '^(pricing|plan|credit|promotion|catalog|banner|app_config|disclosure|rate_benchmark|revenue_target|order|offensive_term|staff\\.(role|deactivate))')::int AS changes,
               max(a.created_at) AS last_at
          FROM audit_logs a JOIN "Member" m ON m.id = a.actor_member_id LEFT JOIN staff_roles sr ON sr.id = m.staff_role_id
         WHERE a.created_at >= ${p.from}::timestamptz AND m.role <> 'member'
         GROUP BY m.id, sr.name ORDER BY count(*) DESC LIMIT 50`,
      this.db.$queryRaw<Record<string, number>[]>`SELECT
          (SELECT count(*) FROM reports WHERE created_at >= ${p.from}::timestamptz)::int AS reports_opened,
          (SELECT count(*) FROM reports WHERE created_at >= ${p.from}::timestamptz AND source = 'AUTO_FLAG')::int AS auto_flagged,
          (SELECT count(*) FROM chat_threads WHERE contact_flagged_at >= ${p.from}::timestamptz)::int AS contact_sharing,
          (SELECT count(*) FROM chat_messages WHERE created_at >= ${p.from}::timestamptz AND mask_hits > 0)::int AS masked_messages,
          (SELECT count(*) FROM blocks WHERE created_at >= ${p.from}::timestamptz)::int AS blocks,
          (SELECT count(*) FROM moderation_actions WHERE created_at >= ${p.from}::timestamptz AND action = 'WARN')::int AS warnings,
          (SELECT count(*) FROM moderation_actions WHERE created_at >= ${p.from}::timestamptz AND action IN ('SUSPEND', 'BLOCK'))::int AS suspensions,
          (SELECT count(*) FROM account_deletion_requests WHERE requested_at >= ${p.from}::timestamptz)::int AS deletion_requests,
          (SELECT count(*) FROM account_deletion_requests WHERE cancelled_at IS NULL AND completed_at IS NULL)::int AS deletions_pending`,
      this.db.$queryRaw<{ reason: string; count: number }[]>`
        SELECT reason::text, count(*)::int AS count FROM reports
         WHERE created_at >= ${p.from}::timestamptz GROUP BY 1 ORDER BY 2 DESC`,
    ]);
    const s = one(support);
    return {
      queues: queues
        .map((q) => ({
          queue: q.queue,
          closed: q.closed,
          rejectedRate: rate(q.rejected, q.closed),
          onTimeRate: rate(q.on_time, q.closed),
          medianHours: round1(q.median_hours),
          p90Hours: round1(q.p90_hours),
          backlog: q.backlog,
          oldestHours: round1(q.oldest_hours),
        }))
        .sort((a, b) => b.backlog - a.backlog),
      support: {
        opened: s.opened,
        answeredRate: rate(s.answered, s.opened),
        medianFirstReplyHours: round1(s.first_reply_hours),
      },
      staff: staff.map(({ last_at, ...row }) => ({ ...row, lastAt: last_at })),
      safety: one(safety),
      reportReasons: reportMix,
    };
  }

  // ------------------------------------------------------------------ one post

  /** Performance of one post, for the listing screen. */
  async listing(id: string) {
    const [row] = await this.db.$queryRaw<
      {
        views: number;
        applications: number;
        opened: number;
        shortlisted: number;
        selected: number;
        declined: number;
        withdrawn: number;
        auditions: number;
        unlocks: number;
        invitations: number;
        invitations_accepted: number;
      }[]
    >`SELECT
        (SELECT COALESCE(sum(views), 0) FROM listing_view_days WHERE listing_id = ${id}::uuid)::int AS views,
        count(*)::int AS applications, count(reviewed_at)::int AS opened, count(shortlisted_at)::int AS shortlisted,
        count(selected_at)::int AS selected, count(declined_at)::int AS declined, count(withdrawn_at)::int AS withdrawn,
        count(audition_video_id)::int AS auditions,
        (SELECT count(*) FROM chat_threads WHERE listing_id = ${id}::uuid)::int AS unlocks,
        (SELECT count(*) FROM invitations WHERE listing_id = ${id}::uuid)::int AS invitations,
        (SELECT count(*) FROM invitations WHERE listing_id = ${id}::uuid AND status = 'ACCEPTED')::int AS invitations_accepted
      FROM applications WHERE listing_id = ${id}::uuid`;
    return row;
  }
}
