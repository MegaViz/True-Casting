/**
 * Platform schedules:
 *  - metrics.rollup (15 min): today's and yesterday's daily_metrics (IST days)
 *  - outbox.cleanup: published outbox rows older than 7 days, errors unseen for
 *    90 days and activity days older than 400 days
 *  - idempotency.cleanup: expired Postgres idempotency keys
 *  - auth.purge: expired/used auth tokens (moved from the api process)
 */
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { OUTBOX_PARKED_CODE } from "../../core/events/outbox.relay";
import { PrismaService } from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { AuthService } from "../auth/auth.service";

interface MetricRow {
  metric: string;
  dimension: string;
  value: bigint;
}

@Injectable()
export class PlatformProcessor implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly auth: AuthService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("metrics.rollup", async () => {
      await this.rollup(0);
      await this.rollup(1);
    });
    this.registry.register("outbox.cleanup", async () => {
      await this.db.outboxEvent.deleteMany({
        where: { publishedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } },
      });
      await this.db.errorEvent.deleteMany({
        where: {
          lastSeenAt: { lt: new Date(Date.now() - 90 * 86_400_000) },
          OR: [
            { code: null },
            { code: { not: OUTBOX_PARKED_CODE } },
            { resolvedAt: { not: null } },
          ],
        },
      });
      await this.db.memberActivityDay.deleteMany({
        where: { day: { lt: new Date(Date.now() - 400 * 86_400_000) } },
      });
    });
    this.registry.register("idempotency.cleanup", async () => {
      await this.db.idempotencyKey.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
    });
    this.registry.register("auth.purge", () => this.auth.purgeExpiredTokens());
    this.registry.register("auth.reset_request", (data) =>
      this.auth.processResetRequest(String(data.emailEnc)),
    );
  }

  /** Recomputes one IST day (`daysAgo` = 0 for today) and upserts every metric. */
  async rollup(daysAgo: number): Promise<number> {
    const ist = new Date(Date.now() + 330 * 60_000 - daysAgo * 86_400_000);
    const day = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()),
    );
    const dayText = day.toISOString().slice(0, 10);
    const from = new Date(day.getTime() - 330 * 60_000);
    const to = new Date(from.getTime() + 86_400_000);
    const rows = await this.db.$queryRaw<MetricRow[]>`
      SELECT 'signups' AS metric, COALESCE(account_type::text, 'STAFF') AS dimension, count(*)::bigint AS value
        FROM "Member" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} GROUP BY account_type
      UNION ALL
      SELECT 'listings_created', type::text, count(*)::bigint FROM listings WHERE created_at >= ${from} AND created_at < ${to} GROUP BY type
      UNION ALL
      SELECT 'listings_published', type::text, count(*)::bigint FROM listings WHERE published_at >= ${from} AND published_at < ${to} GROUP BY type
      UNION ALL
      SELECT 'applications', '', count(*)::bigint FROM applications WHERE created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'selections', '', count(*)::bigint FROM applications WHERE selected_at >= ${from} AND selected_at < ${to}
      UNION ALL
      SELECT 'shortlists', '', count(*)::bigint FROM applications WHERE shortlisted_at >= ${from} AND shortlisted_at < ${to}
      UNION ALL
      SELECT 'applications_by_city', COALESCE(tp.city_id::text, 'unknown'), count(*)::bigint
        FROM applications a JOIN talent_profiles tp ON tp.id = a.talent_id
       WHERE a.created_at >= ${from} AND a.created_at < ${to} GROUP BY tp.city_id
      UNION ALL
      SELECT 'selections_by_city', COALESCE(tp.city_id::text, 'unknown'), count(*)::bigint
        FROM applications a JOIN talent_profiles tp ON tp.id = a.talent_id
       WHERE a.selected_at >= ${from} AND a.selected_at < ${to} GROUP BY tp.city_id
      UNION ALL
      SELECT 'unlocks', CASE WHEN application_id IS NULL THEN 'DIRECT' ELSE 'APPLICANT' END, count(*)::bigint
        FROM chat_threads WHERE unlocked_at >= ${from} AND unlocked_at < ${to} GROUP BY 2
      UNION ALL
      SELECT 'refunds', '', count(*)::bigint FROM credit_ledger WHERE reason = 'NO_REPLY_REFUND' AND created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'credits_sold', '', COALESCE(sum(delta), 0)::bigint FROM credit_ledger WHERE reason IN ('PURCHASE', 'PLAN_GRANT') AND created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'revenue_paise', '', COALESCE(sum(total_paise), 0)::bigint FROM orders WHERE status = 'PAID' AND fulfilled_at >= ${from} AND fulfilled_at < ${to}
      UNION ALL
      SELECT 'reports_opened', '', count(*)::bigint FROM reports WHERE created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'reports_resolved', '', count(*)::bigint FROM reports WHERE resolved_at >= ${from} AND resolved_at < ${to}
      UNION ALL
      SELECT 'verification_turnaround_minutes', '',
             COALESCE(avg(EXTRACT(EPOCH FROM (reviewed_at - submitted_at)) / 60), 0)::bigint
        FROM company_verifications WHERE reviewed_at >= ${from} AND reviewed_at < ${to}
      UNION ALL
      SELECT 'active_members', m.account_type::text, count(DISTINCT d.member_id)::bigint
        FROM member_activity_days d JOIN "Member" m ON m.id = d.member_id
       WHERE d.day = ${dayText}::date AND m.account_type IS NOT NULL GROUP BY m.account_type
      UNION ALL
      SELECT 'active_by_client', d.client::text, count(DISTINCT d.member_id)::bigint
        FROM member_activity_days d JOIN "Member" m ON m.id = d.member_id
       WHERE d.day = ${dayText}::date AND m.account_type IS NOT NULL GROUP BY d.client
      UNION ALL
      SELECT 'listing_views', '', COALESCE(sum(views), 0)::bigint FROM listing_view_days WHERE day = ${dayText}::date
      UNION ALL
      SELECT 'messages', '', count(*)::bigint FROM chat_messages WHERE kind = 'TEXT' AND created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'invitations', '', count(*)::bigint FROM invitations WHERE created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'negotiations', '', count(*)::bigint FROM negotiations WHERE created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'support_opened', '', count(*)::bigint FROM support_threads WHERE created_at >= ${from} AND created_at < ${to}
      UNION ALL
      SELECT 'deletion_requests', '', count(*)::bigint FROM account_deletion_requests WHERE requested_at >= ${from} AND requested_at < ${to}
      UNION ALL
      SELECT 'refunded_paise', '', COALESCE(sum(total_paise), 0)::bigint FROM credit_notes WHERE issued_at >= ${from} AND issued_at < ${to}`;
    // Stock figures have no history to recompute, so only today's value is written.
    if (daysAgo === 0)
      rows.push(
        ...(await this.db.$queryRaw<MetricRow[]>`
          SELECT 'mrr_paise' AS metric, '' AS dimension,
                 COALESCE(sum(p.price_paise / CASE p.interval WHEN 'MONTH' THEN 1 WHEN 'QUARTER' THEN 3 ELSE 12 END), 0)::bigint AS value
            FROM subscriptions s JOIN plans p ON p.id = s.plan_id WHERE s.status = 'ACTIVE'
          UNION ALL
          SELECT 'active_subscriptions', '', count(*)::bigint FROM subscriptions WHERE status = 'ACTIVE'
          UNION ALL
          SELECT 'credits_outstanding', '', COALESCE(sum(balance), 0)::bigint FROM wallets
          UNION ALL
          SELECT 'live_listings', '', count(*)::bigint FROM listings WHERE status = 'LIVE'`),
      );
    // Unlocks had one undivided row per day before the applicant/direct split.
    await this.db.dailyMetric.deleteMany({
      where: { day, metric: "unlocks", dimension: "" },
    });
    for (const row of rows) {
      await this.db.dailyMetric.upsert({
        where: {
          day_metric_dimension: {
            day,
            metric: row.metric,
            dimension: row.dimension,
          },
        },
        create: {
          day,
          metric: row.metric,
          dimension: row.dimension,
          value: row.value,
        },
        update: { value: row.value },
      });
    }
    return rows.length;
  }
}
