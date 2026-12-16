/**
 * Platform visibility for leadership: alerts, system health, grouped errors,
 * the recent domain-event stream and one member's activity timeline.
 * Payloads, message texts and tokens are never returned.
 */
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { envConfig } from "../../config/env.validation";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { CacheService } from "../../core/cache/cache.service";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { DomainError } from "../../core/errors/domain-error";
import { MAX_OUTBOX_ATTEMPTS } from "../../core/events/outbox.relay";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { QueueService } from "../../core/queue/queue.service";
import { QUEUES, type QueueName, SCHEDULES } from "../../core/queue/queues";
import { RedisService } from "../../core/redis/redis.service";
import { StorageService } from "../../core/storage/storage.service";
import { buildAlerts } from "./insights.rules";

type Actor = AuditActor & { user: AuthUser };

interface HealthRow {
  timezone: string;
  rollup_age: number | null;
  outbox_pending: number;
  outbox_lag: number;
  errors_24h: number;
  media_stuck: number;
  media_failed_24h: number;
  orders_paid_7d: number;
  orders_failed_7d: number;
  past_due: number;
  overdue_verifications: number;
  p0_reports: number;
  overdue_support: number;
  stale_listings: number;
  failed_sign_ins: number;
  pending_deletions: number;
}

export interface TimelineRow {
  at: Date;
  key: string;
  kind: string;
  title: string;
  detail: string | null;
  href: string | null;
}

@Injectable()
export class SystemService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly redis: RedisService,
    private readonly queues: QueueService,
    private readonly flags: FeatureFlagsService,
    private readonly audit: AuditWriter,
    private readonly storage: StorageService,
  ) {}

  /** True when file storage answers within 3 s (a missing object still proves the connection). */
  private async storageReachable(): Promise<boolean> {
    try {
      const sample = await this.db.mediaAsset.findFirst({
        where: { status: "READY" },
        orderBy: { createdAt: "desc" },
        select: { bucket: true, objectKey: true },
      });
      await Promise.race([
        this.storage.head(
          sample?.bucket ?? "PUBLIC_MEDIA",
          sample?.objectKey ?? "healthcheck/ping",
        ),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), 3000),
        ),
      ]);
      return true;
    } catch {
      return false;
    }
  }

  /** Cached 30 s: the dashboard and the system screen poll it. */
  health() {
    return this.cache.getOrSet("admin:system-health", 30, () => this.load());
  }

  private async load() {
    // A failing database makes this endpoint fail too; the alert list covers the rest.
    const [redis, rows, deliveries, queues, flags, heartbeatRaw, storageOk] =
      await Promise.all([
        this.redis.ping(),
        this.db.$queryRaw<HealthRow[]>`SELECT
        current_setting('TimeZone') AS timezone,
        (SELECT EXTRACT(EPOCH FROM now() - max(updated_at)) / 60 FROM daily_metrics WHERE metric = 'revenue_paise')::float8 AS rollup_age,
        (SELECT count(*) FROM outbox_events WHERE published_at IS NULL AND attempts < ${MAX_OUTBOX_ATTEMPTS})::int AS outbox_pending,
        (SELECT COALESCE(EXTRACT(EPOCH FROM now() - min(created_at)) / 60, 0) FROM outbox_events WHERE published_at IS NULL AND attempts < ${MAX_OUTBOX_ATTEMPTS})::float8 AS outbox_lag,
        (SELECT count(*) FROM error_events WHERE resolved_at IS NULL AND last_seen_at >= now() - interval '24 hours')::int AS errors_24h,
        (SELECT count(*) FROM media_assets WHERE status IN ('UPLOADED', 'PROCESSING') AND updated_at < now() - interval '1 hour')::int AS media_stuck,
        (SELECT count(*) FROM media_assets WHERE status = 'FAILED' AND updated_at >= now() - interval '24 hours')::int AS media_failed_24h,
        (SELECT count(*) FROM orders WHERE status IN ('PAID', 'REFUNDED') AND created_at >= now() - interval '7 days')::int AS orders_paid_7d,
        (SELECT count(*) FROM orders WHERE status = 'FAILED' AND created_at >= now() - interval '7 days')::int AS orders_failed_7d,
        (SELECT count(*) FROM subscriptions WHERE status = 'PAST_DUE')::int AS past_due,
        ((SELECT count(*) FROM company_verifications WHERE status = 'UNDER_REVIEW' AND submitted_at < now() - interval '24 hours')
          + (SELECT count(*) FROM kyc_submissions WHERE status = 'PENDING' AND created_at < now() - interval '24 hours')
          + (SELECT count(*) FROM guardian_consents WHERE status = 'PENDING' AND archived_at IS NULL AND consented_at < now() - interval '24 hours'))::int AS overdue_verifications,
        (SELECT count(*) FROM reports WHERE status <> 'RESOLVED' AND priority = 0)::int AS p0_reports,
        (SELECT count(*) FROM support_threads WHERE status = 'OPEN' AND last_message_at < now() - interval '24 hours')::int AS overdue_support,
        (SELECT count(*) FROM listings l WHERE l.status = 'LIVE' AND l.published_at < now() - interval '7 days'
            AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.listing_id = l.id))::int AS stale_listings,
        (SELECT count(*) FROM audit_logs WHERE action = 'staff.sign_in_failed' AND created_at >= now() - interval '24 hours')::int AS failed_sign_ins,
        (SELECT count(*) FROM account_deletion_requests WHERE cancelled_at IS NULL AND completed_at IS NULL)::int AS pending_deletions`,
        this.db.$queryRaw<
          { channel: string; status: string; count: number; cost: number }[]
        >`SELECT channel::text, status::text, count(*)::int AS count, COALESCE(sum(cost_paise), 0)::float8 AS cost
          FROM notification_deliveries WHERE created_at >= now() - interval '24 hours' GROUP BY 1, 2 ORDER BY 1, 2`,
        this.failedJobCounts(),
        this.flags.all(),
        this.redis.cache
          .get(this.redis.key("worker:heartbeat"))
          .catch(() => null),
        this.storageReachable(),
      ]);
    const row = rows[0];
    if (!row) throw new Error("Aggregate query returned no row");
    const heartbeatMs = heartbeatRaw ? Number(heartbeatRaw) : NaN;
    const heartbeatAge = Number.isFinite(heartbeatMs)
      ? Math.max(0, (Date.now() - heartbeatMs) / 60_000)
      : null;
    const workerAge =
      row.rollup_age !== null && heartbeatAge !== null
        ? Math.min(row.rollup_age, heartbeatAge)
        : (heartbeatAge ?? row.rollup_age);
    const delivered = (status: string) =>
      deliveries
        .filter((d) => d.status === status)
        .reduce((sum, d) => sum + d.count, 0);
    return {
      generatedAt: new Date().toISOString(),
      alerts: buildAlerts({
        database: true,
        redis: redis.cache && redis.queue,
        databaseTimezone: row.timezone,
        rollupAgeMinutes: workerAge,
        outboxLagMinutes: row.outbox_lag,
        failedJobs: queues,
        openErrors24h: row.errors_24h,
        deliveriesSent24h: delivered("SENT"),
        deliveriesFailed24h: delivered("FAILED"),
        mediaStuck: row.media_stuck,
        paymentsPaid7d: row.orders_paid_7d,
        paymentsFailed7d: row.orders_failed_7d,
        pastDueSubscriptions: row.past_due,
        overdueVerifications: row.overdue_verifications,
        openP0Reports: row.p0_reports,
        overdueSupport: row.overdue_support,
        staleLiveListings: row.stale_listings,
        failedStaffSignIns24h: row.failed_sign_ins,
        pendingDeletions: row.pending_deletions,
      }),
      services: {
        database: true,
        databaseTimezone: row.timezone,
        redisCache: redis.cache,
        redisQueue: redis.queue,
        storage: storageOk,
        workerLastSeenMinutes:
          workerAge === null ? null : Math.round(workerAge),
      },
      outbox: {
        pending: row.outbox_pending,
        lagMinutes: Math.round(row.outbox_lag),
      },
      media: { stuck: row.media_stuck, failed24h: row.media_failed_24h },
      deliveries: deliveries.map((d) => ({
        channel: d.channel,
        status: d.status,
        count: d.count,
        costPaise: d.cost,
      })),
      providers: {
        otp: envConfig.OTP_PROVIDER,
        payments: envConfig.PAYMENTS_PROVIDER,
        storage: envConfig.STORAGE_PROVIDER,
      },
      featureFlags: flags,
      schedules: SCHEDULES.map((s) => ({
        job: s.job,
        every: s.every
          ? `Every ${Math.round(s.every / 60_000)} min`
          : (s.cron ?? ""),
      })),
    };
  }

  private async failedJobCounts(): Promise<number> {
    const counts = await Promise.all(
      (Object.keys(QUEUES) as QueueName[]).map((name) =>
        this.queues
          .queue(name)
          .getFailedCount()
          .catch(() => 0),
      ),
    );
    return counts.reduce((sum, count) => sum + count, 0);
  }

  // ------------------------------------------------------------------ errors

  async errors(query: {
    status: "open" | "resolved";
    source?: "API" | "JOB";
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db.errorEvent.findMany({
      where: {
        resolvedAt: query.status === "open" ? null : { not: null },
        ...(query.source ? { source: query.source } : {}),
        ...(after
          ? {
              OR: [
                { lastSeenAt: { lt: new Date(after.at) } },
                {
                  lastSeenAt: new Date(after.at),
                  fingerprint: { lt: after.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ lastSeenAt: "desc" }, { fingerprint: "desc" }],
      take: query.limit + 1,
    });
    return toPage(
      rows,
      query.limit,
      (row) => row,
      (row) => ({ at: row.lastSeenAt.toISOString(), id: row.fingerprint }),
    );
  }

  /** Hides a fixed error; it reopens by itself when it happens again. */
  async resolveError(actor: Actor, fingerprint: string) {
    await runInTransaction(async (tx) => {
      const updated = await tx.errorEvent.updateMany({
        where: { fingerprint, resolvedAt: null },
        data: { resolvedAt: new Date(), resolvedBy: actor.user.id },
      });
      if (updated.count !== 1) throw new DomainError("NOT_FOUND");
      await this.audit.write(tx, actor, {
        action: "error.resolve",
        entityType: "error_event",
        entityId: fingerprint,
      });
    });
    await this.cache.del("admin:system-health");
    return { fingerprint, resolved: true };
  }

  // ------------------------------------------------------------------ platform events

  /** Domain events of the last 7 days (the outbox); payloads stay private. */
  async events(query: {
    type?: string;
    aggregateId?: string;
    cursor?: string;
    limit: number;
  }) {
    const after = decodeCursor<{ id: string }>(query.cursor);
    const rows = await this.db.outboxEvent.findMany({
      where: {
        ...(query.type ? { eventType: query.type } : {}),
        ...(query.aggregateId ? { aggregateId: query.aggregateId } : {}),
        ...(after ? { id: { lt: BigInt(after.id) } } : {}),
      },
      orderBy: { id: "desc" },
      take: query.limit + 1,
      select: {
        id: true,
        eventType: true,
        aggregateType: true,
        aggregateId: true,
        createdAt: true,
        publishedAt: true,
      },
    });
    return toPage(
      rows,
      query.limit,
      (row) => ({ ...row, id: row.id.toString() }),
      (row) => ({ id: row.id.toString() }),
    );
  }

  // ------------------------------------------------------------------ member timeline

  /**
   * Everything one member did, newest first; reading it is audited.
   * shortcut: reads the member's whole history per page (index lookups); move to
   * per-source keyset limits when one account passes ~50k events.
   */
  async timeline(
    actor: Actor,
    memberId: string,
    query: { kind?: string; cursor?: string; limit: number },
  ) {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: {
        talentProfile: { select: { id: true } },
        companyProfile: { select: { id: true } },
        companyMembership: { select: { companyId: true } },
      },
    });
    if (!member) throw new DomainError("NOT_FOUND");
    const after = decodeCursor<{ at: string; key: string }>(query.cursor);
    if (after && Number.isNaN(Date.parse(after.at)))
      throw new DomainError("VALIDATION_ERROR", { cursor: "Invalid cursor" });
    const talentId = member.talentProfile?.id ?? null;
    const companyId =
      member.companyProfile?.id ?? member.companyMembership?.companyId ?? null;
    const page = after
      ? Prisma.sql`AND (at, key) < (${new Date(after.at)}::timestamptz, ${after.key})`
      : Prisma.empty;
    const kind = query.kind
      ? Prisma.sql`AND kind = ${query.kind}`
      : Prisma.empty;
    const rows = await this.db.$queryRaw<
      TimelineRow[]
    >`WITH ev (at, key, kind, title, detail, href) AS (
        SELECT "createdAt" AT TIME ZONE 'UTC', 'account', 'ACCOUNT', 'Account created', NULL::text, NULL::text FROM "Member" WHERE id = ${memberId}::uuid
        UNION ALL SELECT day::timestamp AT TIME ZONE 'Asia/Kolkata', 'active:' || day || client, 'ACTIVITY', 'Active on ' || lower(client::text), NULL, NULL FROM member_activity_days WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT created_at, 'device:' || id, 'ACTIVITY', 'App installed on ' || lower(platform::text), app_version, NULL FROM devices WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT granted_at, 'consent:' || kind || version, 'ACCOUNT', 'Accepted ' || replace(lower(kind::text), '_', ' '), 'version ' || version, NULL FROM member_consents WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT revoked_at, 'unconsent:' || kind || version, 'ACCOUNT', 'Withdrew ' || replace(lower(kind::text), '_', ' '), 'version ' || version, NULL FROM member_consents WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT requested_at, 'deletion', 'ACCOUNT', 'Requested account deletion', 'scheduled for ' || scheduled_for::date, NULL FROM account_deletion_requests WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT created_at, 'kyc:' || id, 'VERIFICATION', 'Submitted ' || replace(lower(doc_type::text), '_', ' ') || ' for review', NULL, '/admin/verifications/kyc/' || id FROM kyc_submissions WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT reviewed_at, 'kycdone:' || id, 'VERIFICATION', 'Identity ' || lower(status::text), reason, '/admin/verifications/kyc/' || id FROM kyc_submissions WHERE member_id = ${memberId}::uuid
        UNION ALL SELECT submitted_at, 'cv:' || id, 'VERIFICATION', 'Submitted business verification', NULL, '/admin/verifications/companies/' || id FROM company_verifications WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT reviewed_at, 'cvdone:' || id, 'VERIFICATION', 'Business verification ' || lower(status::text), reason, '/admin/verifications/companies/' || id FROM company_verifications WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT e.created_at, 'app:' || e.id, 'APPLICATION',
            CASE e.to_status WHEN 'APPLIED' THEN 'Applied to ' ELSE initcap(e.to_status::text) || ': ' END || l.title, e.note, '/admin/listings/' || l.id
          FROM application_events e JOIN applications a ON a.id = e.application_id JOIN listings l ON l.id = a.listing_id
         WHERE a.talent_id = ${talentId}::uuid OR (a.company_id = ${companyId}::uuid AND e.actor_member_id = ${memberId}::uuid)
        UNION ALL SELECT submitted_at, 'sub:' || id, 'POST', 'Submitted post: ' || title, NULL, '/admin/listings/' || id FROM listings WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT published_at, 'pub:' || id, 'POST', 'Post went live: ' || title, NULL, '/admin/listings/' || id FROM listings WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT closed_at, 'close:' || id, 'POST', 'Post closed: ' || title, NULL, '/admin/listings/' || id FROM listings WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT i.created_at, 'inv:' || i.id, 'INVITATION', 'Invitation for ' || l.title, lower(i.status::text), '/admin/listings/' || l.id
          FROM invitations i JOIN listings l ON l.id = i.listing_id WHERE i.talent_id = ${talentId}::uuid OR i.company_id = ${companyId}::uuid
        UNION ALL SELECT t.unlocked_at, 'chat:' || t.id, 'CHAT', 'Chat unlocked: ' || l.title, NULL, '/admin/listings/' || l.id
          FROM chat_threads t JOIN listings l ON l.id = t.listing_id WHERE t.talent_member_id = ${memberId}::uuid OR t.company_id = ${companyId}::uuid
        UNION ALL SELECT max(created_at), 'msg:' || (created_at AT TIME ZONE 'Asia/Kolkata')::date, 'CHAT', 'Sent ' || count(*) || ' message(s)', NULL, NULL
          FROM chat_messages WHERE sender_member_id = ${memberId}::uuid AND kind <> 'SYSTEM' GROUP BY (created_at AT TIME ZONE 'Asia/Kolkata')::date
        UNION ALL SELECT created_at, 'credit:' || id, 'CREDITS', replace(initcap(reason::text), '_', ' ') || ' ' || to_char(delta, 'FMSG999990'), note, NULL FROM credit_ledger WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT created_at, 'order:' || id, 'PAYMENT', 'Started checkout for INR ' || (total_paise / 100), lower(status::text), NULL FROM orders WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT fulfilled_at, 'paid:' || id, 'PAYMENT', 'Paid INR ' || (total_paise / 100), replace(lower(kind::text), '_', ' '), NULL FROM orders WHERE company_id = ${companyId}::uuid
        UNION ALL SELECT created_at, 'rep:' || id, 'SAFETY', 'Reported a ' || lower(target_type::text), replace(lower(reason::text), '_', ' '), '/admin/reports/' || id FROM reports WHERE reporter_member_id = ${memberId}::uuid
        UNION ALL SELECT created_at, 'repd:' || id, 'SAFETY', 'Was reported', replace(lower(reason::text), '_', ' '), '/admin/reports/' || id FROM reports WHERE target_member_id = ${memberId}::uuid
        UNION ALL SELECT created_at, 'mod:' || id, 'SAFETY', 'Moderation: ' || lower(action::text), reason, NULL FROM moderation_actions WHERE target_type = 'MEMBER' AND target_id = ${memberId}
        UNION ALL SELECT created_at, 'block:' || blocked_member_id, 'SAFETY', 'Blocked a member', NULL, '/admin/users/' || blocked_member_id FROM blocks WHERE blocker_member_id = ${memberId}::uuid
        UNION ALL SELECT created_at, 'sup:' || id, 'SUPPORT', 'Contacted support', lower(category::text), '/admin/support/' || id FROM support_threads WHERE member_id = ${memberId}::uuid
      )
      SELECT at, key, kind, title, detail, href FROM ev
       WHERE at IS NOT NULL ${page} ${kind}
       ORDER BY at DESC, key DESC LIMIT ${query.limit + 1}::int`;
    if (!after)
      await runInTransaction((tx) =>
        this.audit.write(tx, actor, {
          action: "users.activity.read",
          entityType: "member",
          entityId: memberId,
        }),
      );
    return toPage(
      rows,
      query.limit,
      (row) => row,
      (row) => ({ at: row.at.toISOString(), key: row.key }),
    );
  }
}
