/**
 * In-app notifications with Socket.io push and channel fan-out (email via
 * Resend; push and WhatsApp through their Phase 1 noop adapters, recorded as
 * SKIPPED deliveries). Dispatch is idempotent through `dedupe_key`.
 */
import { Inject, Injectable } from "@nestjs/common";
import type {
  Locale,
  Notification,
  NotificationCategory,
  NotificationChannel,
  Prisma,
} from "@prisma/client";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import {
  PUSH_SENDER,
  type PushSender,
  WHATSAPP_SENDER,
  type WhatsAppSender,
} from "../../core/adapters/adapters";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import type { NotificationIntent } from "../../core/events/domain-events";
import { I18nService } from "../../core/i18n/i18n.service";
import { metrics } from "../../core/observability/metrics";
import { PrismaService } from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";
import { QueueService } from "../../core/queue/queue.service";
import { RealtimeService } from "../../core/realtime/realtime.service";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import { templateEmail } from "../../shared/emails/job";
import Logger from "../../shared/utils/logger.util";
import {
  isNotificationType,
  MINOR_BLOCKED_CATEGORIES,
  NOTIFICATION_TYPES,
  type NotificationType,
  type NotificationTypeDef,
} from "./notification-types";

export const PREFERENCE_CHANNELS: NotificationChannel[] = [
  "PUSH",
  "WHATSAPP",
  "EMAIL",
];
export const STAFF_CATEGORIES: NotificationCategory[] = [
  "STAFF_VERIFICATION",
  "STAFF_LISTING",
  "STAFF_REPORT",
  "STAFF_PAYMENT",
  "STAFF_SUMMARY",
];
export const PREFERENCE_CATEGORIES: NotificationCategory[] = [
  "APPLICATION_STATUS",
  "MESSAGES",
  "MATCHES",
  "VERIFICATION",
  "BILLING",
  "MARKETING",
  "ACCOUNT",
];

const unreadKey = (memberId: string) => `unread:notifications:${memberId}`;

/** Adds ARGV[1] to an existing counter (floor 0, TTL kept); false when the key is absent. */
const BUMP_UNREAD_LUA = `
local current = redis.call('GET', KEYS[1])
if not current then return false end
local value = tonumber(current) + tonumber(ARGV[1])
if value < 0 then value = 0 end
redis.call('SET', KEYS[1], tostring(value), 'KEEPTTL')
return value`;

/** Staff approval of these types sends the Welcome email (one variant per account type). */
const WELCOME_ON: Partial<Record<string, "TALENT" | "COMPANY">> = {
  "kyc.approved": "TALENT",
  "company.verified": "COMPANY",
};

const frontendOrigin = () =>
  (envConfig.FRONTEND_URL || project.url).replace(/\/$/, "");

const DISPATCH_MEMBER_SELECT = {
  id: true,
  status: true,
  locale: true,
  email: true,
  firstName: true,
  phoneE164: true,
  talentProfile: { select: { isMinor: true } },
  notificationPreferences: {
    select: { channel: true, category: true, enabled: true },
  },
  devices: {
    where: {
      revokedAt: null,
      pushToken: { not: null },
      platform: { in: ["ANDROID", "IOS"] },
    },
    select: { pushToken: true, platform: true },
  },
  consents: {
    where: { kind: "WHATSAPP_OPT_IN" as const, revokedAt: null },
    select: { memberId: true },
    take: 1,
  },
} satisfies Prisma.MemberSelect;

type DispatchMember = Prisma.MemberGetPayload<{
  select: typeof DISPATCH_MEMBER_SELECT;
}>;

@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly queues: QueueService,
    private readonly i18n: I18nService,
    private readonly flags: FeatureFlagsService,
    private readonly cache: CacheService,
    private readonly redis: RedisService,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(WHATSAPP_SENDER) private readonly whatsapp: WhatsAppSender,
  ) {}

  render(
    notification: Pick<
      Notification,
      "id" | "type" | "params" | "deepLink" | "readAt" | "createdAt"
    >,
    locale: Locale,
  ) {
    const params = (notification.params ?? {}) as Record<
      string,
      string | number | boolean | null
    >;
    return {
      id: notification.id,
      type: notification.type,
      title: this.i18n.t(
        `notifications.${notification.type}.title`,
        params,
        locale,
      ),
      body: this.i18n.t(
        `notifications.${notification.type}.body`,
        params,
        locale,
      ),
      params,
      deepLink: notification.deepLink,
      read: notification.readAt !== null,
      createdAt: notification.createdAt,
    };
  }

  /** Defaults: everything on except marketing, which needs an explicit opt-in. */
  private preferenceEnabled(
    member: DispatchMember,
    channel: NotificationChannel,
    category: NotificationCategory,
  ): boolean {
    const pref = member.notificationPreferences.find(
      (p) => p.channel === channel && p.category === category,
    );
    return pref
      ? pref.enabled
      : channel !== "WHATSAPP" && category !== "MARKETING";
  }

  private async loadMembers(memberIds: string[]) {
    const rows = await this.db.member.findMany({
      where: { id: { in: [...new Set(memberIds)] } },
      select: DISPATCH_MEMBER_SELECT,
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  /** Policy shared by every dispatch: unknown member, deleted account, minors. */
  private suppressed(
    member: DispatchMember | undefined,
    def: NotificationTypeDef,
  ): boolean {
    return (
      !member ||
      member.status === "DELETED" ||
      Boolean(
        member.talentProfile?.isMinor &&
          MINOR_BLOCKED_CATEGORIES.includes(def.category) &&
          !def.mandatory,
      )
    );
  }

  /**
   * Creates the notification (once per dedupe key) and fans it out. Returns
   * the row, or null when it was a duplicate or suppressed by policy. Database
   * round trips: member (with preferences, devices and consent), insert.
   */
  async dispatch(
    intent: NotificationIntent,
    dedupeKey: string,
  ): Promise<Notification | null> {
    const [created] = await this.dispatchMany([{ intent, dedupeKey }]);
    return created ?? null;
  }

  /**
   * Batch variant for fan-out events (matches): one member query and one
   * `createManyAndReturn` for the whole batch.
   */
  async dispatchMany(
    items: { intent: NotificationIntent; dedupeKey: string }[],
  ): Promise<Notification[]> {
    const valid = items.filter(({ intent }) => {
      if (isNotificationType(intent.type)) return true;
      Logger.warn("Unknown notification type dropped", { type: intent.type });
      return false;
    });
    if (valid.length === 0) return [];
    const members = await this.loadMembers(
      valid.map(({ intent }) => intent.memberId),
    );
    const allowed = valid.filter(({ intent }) => {
      const def = NOTIFICATION_TYPES[intent.type as NotificationType];
      return !this.suppressed(members.get(intent.memberId), def);
    });
    if (allowed.length === 0) return [];
    const created = await this.db.notification.createManyAndReturn({
      data: allowed.map(({ intent, dedupeKey }) => ({
        memberId: intent.memberId,
        type: intent.type,
        params: intent.params ?? {},
        deepLink: intent.deepLink ?? null,
        dedupeKey,
      })),
      skipDuplicates: true,
    });
    for (const notification of created) {
      const member = members.get(notification.memberId);
      if (!member) continue;
      const def = NOTIFICATION_TYPES[notification.type as NotificationType];
      const dto = this.render(notification, member.locale);
      this.realtime.emitToMember(member.id, "notification.new", dto);
      this.realtime.emitToMember(member.id, "unread.count", {
        notifications: await this.bumpUnread(member.id, 1),
      });
      await this.fanOut(notification, def, member, dto);
    }
    return created;
  }

  private async fanOut(
    notification: Notification,
    def: NotificationTypeDef,
    member: DispatchMember,
    dto: ReturnType<NotificationsService["render"]>,
  ): Promise<void> {
    const allowed = (channel: NotificationChannel) =>
      def.mandatory || this.preferenceEnabled(member, channel, def.category);
    await this.queueEmail(notification, def, member, dto, allowed("EMAIL"));
    if (def.push && allowed("PUSH")) {
      const result = await this.push.send(
        member.devices.flatMap(({ pushToken, platform }) =>
          pushToken && platform !== "WEB"
            ? [{ token: pushToken, platform }]
            : [],
        ),
        {
          title: dto.title,
          body: dto.body,
          deepLink: dto.deepLink ?? undefined,
        },
      );
      metrics.pushSent.inc({ platform: "mobile", result: result.status });
      if (result.invalidTokens.length)
        await this.db.device.updateMany({
          where: {
            memberId: member.id,
            pushToken: { in: result.invalidTokens },
          },
          data: { pushToken: null },
        });
      await this.recordDelivery(
        notification.id,
        "PUSH",
        result.status,
        result.error,
      );
    }
    if (
      def.whatsapp &&
      member.phoneE164 &&
      allowed("WHATSAPP") &&
      member.consents.length > 0
    ) {
      const result = await this.whatsapp.send(
        member.phoneE164,
        notification.type,
        member.locale,
        dto.params,
      );
      await this.recordDelivery(
        notification.id,
        "WHATSAPP",
        result.status,
        result.error,
      );
    }
    // No SOCKET delivery row: the emit is fire-and-forget and records nothing useful.
  }

  /** Welcome on approval, otherwise the type's email (if flagged, enabled and allowed). */
  private async queueEmail(
    notification: Notification,
    def: NotificationTypeDef,
    member: DispatchMember,
    dto: ReturnType<NotificationsService["render"]>,
    emailAllowed: boolean,
  ): Promise<void> {
    const welcome = WELCOME_ON[notification.type];
    if (welcome && member.email) {
      // Sent once per member on staff approval (Q-E1); replaces the generic email for that type.
      await this.queues.add(
        "email.send",
        templateEmail(
          "welcome",
          member.email,
          { firstName: member.firstName || undefined, audience: welcome },
          {
            locale: member.locale,
            // Deep links are app-scheme URLs; the web root sends a signed-in member to their dashboard.
            secrets: { link: `${frontendOrigin()}/` },
          },
        ),
        { jobId: `email:welcome:${member.id}` },
      );
    } else if (
      def.email &&
      member.email &&
      (await this.flags.isEnabled("emailNotifications")) &&
      emailAllowed
    ) {
      await this.queues.add(
        "email.send",
        templateEmail(
          def.category === "ACCOUNT" ? "account_status" : "notification",
          member.email,
          {
            title: dto.title,
            paragraphs: [dto.body],
          },
          {
            locale: member.locale,
            notificationId: notification.id,
            // Mandatory mail (account status, staff alerts' required types) carries no unsubscribe.
            ...(def.mandatory
              ? {}
              : {
                  unsubscribe: { memberId: member.id, category: def.category },
                }),
          },
        ),
        { jobId: `email:notification:${notification.id}` },
      );
    }
  }

  async recordDelivery(
    notificationId: string,
    channel: "SOCKET" | "PUSH" | "WHATSAPP" | "EMAIL",
    status: "SENT" | "SKIPPED" | "FAILED",
    error?: string,
  ) {
    await this.db.notificationDelivery.upsert({
      where: { notificationId_channel: { notificationId, channel } },
      create: { notificationId, channel, status, error: error ?? null },
      update: { status, error: error ?? null, attempts: { increment: 1 } },
    });
  }

  async list(
    memberId: string,
    locale: Locale,
    cursor: string | undefined,
    limit: number,
  ) {
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const rows = await this.db.notification.findMany({
      where: {
        memberId,
        ...(after
          ? {
              OR: [
                { createdAt: { lt: new Date(after.at) } },
                { createdAt: new Date(after.at), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    return toPage(
      rows,
      limit,
      (row) => this.render(row, locale),
      (row) => ({ at: row.createdAt.toISOString(), id: row.id }),
    );
  }

  async unreadCount(memberId: string): Promise<number> {
    return this.cache.getOrSet(unreadKey(memberId), 600, () =>
      this.db.notification.count({ where: { memberId, readAt: null } }),
    );
  }

  /**
   * Adjusts the cached unread counter in place (never below 0) when it
   * exists; on a miss it is rebuilt from the database, which already
   * reflects the change.
   */
  private async bumpUnread(memberId: string, delta: number): Promise<number> {
    try {
      const next = await this.redis.cache.eval(
        BUMP_UNREAD_LUA,
        1,
        this.redis.key(unreadKey(memberId)),
        delta,
      );
      if (typeof next === "number") return next;
    } catch (error) {
      Logger.warn("Unread counter update failed", {
        message: (error as Error).message,
      });
    }
    await this.cache.del(unreadKey(memberId));
    return this.unreadCount(memberId);
  }

  async markRead(
    memberId: string,
    input: { ids?: string[]; all?: boolean },
  ): Promise<number> {
    const result = await this.db.notification.updateMany({
      where: {
        memberId,
        readAt: null,
        ...(input.all ? {} : { id: { in: input.ids ?? [] } }),
      },
      data: { readAt: new Date() },
    });
    this.realtime.emitToMember(memberId, "unread.count", {
      notifications: await this.bumpUnread(memberId, -result.count),
    });
    return result.count;
  }

  /** Members choose per channel; staff choose the alert emails they want. */
  /** Email unsubscribe link: switches one category off on the EMAIL channel. */
  async unsubscribeEmail(
    memberId: string,
    category: NotificationCategory,
  ): Promise<void> {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: { id: true },
    });
    if (!member) return;
    await this.db.notificationPreference.upsert({
      where: {
        memberId_channel_category: { memberId, channel: "EMAIL", category },
      },
      create: { memberId, channel: "EMAIL", category, enabled: false },
      update: { enabled: false },
    });
  }

  async preferences(memberId: string, staff = false) {
    const rows = await this.db.notificationPreference.findMany({
      where: { memberId },
    });
    const channels: NotificationChannel[] = staff
      ? ["EMAIL"]
      : PREFERENCE_CHANNELS;
    return channels.flatMap((channel) =>
      (staff ? STAFF_CATEGORIES : PREFERENCE_CATEGORIES).map((category) => ({
        channel,
        category,
        enabled:
          rows.find((r) => r.channel === channel && r.category === category)
            ?.enabled ??
          (channel !== "WHATSAPP" && category !== "MARKETING"),
      })),
    );
  }

  async setPreferences(
    memberId: string,
    items: {
      channel: NotificationChannel;
      category: NotificationCategory;
      enabled: boolean;
    }[],
    staff = false,
  ) {
    const allowed = staff ? STAFF_CATEGORIES : PREFERENCE_CATEGORIES;
    if (items.some((item) => !allowed.includes(item.category)))
      throw new DomainError("VALIDATION_ERROR", {
        category: "Not available for this account",
      });
    await this.db.$transaction(
      items.map((item) =>
        this.db.notificationPreference.upsert({
          where: {
            memberId_channel_category: {
              memberId,
              channel: item.channel,
              category: item.category,
            },
          },
          create: { memberId, ...item },
          update: { enabled: item.enabled },
        }),
      ),
    );
    return this.preferences(memberId, staff);
  }

  async purgeOld(): Promise<void> {
    await this.db.notificationDelivery.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) } },
    });
    await this.db.notification.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - 90 * 86_400_000) } },
    });
  }
}
