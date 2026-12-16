/**
 * Chat worker handlers:
 *  - chat.moderation: offensive-term matching (Aho-Corasick, reloaded when
 *    admins edit terms) → FLAGGED + auto report; 3 masking hits in a thread →
 *    CONTACT_SHARING report; offline recipients get at most one message
 *    notification per thread per 10 minutes.
 *  - chat.reveal: contacts revealed after the application is SELECTED.
 *  - refund.check (delayed per thread) and refund.sweep (every 15 min).
 */
import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { encryptField } from "../../core/crypto/field-encryption";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { RealtimeService } from "../../core/realtime/realtime.service";
import { CHANNELS, RedisService } from "../../core/redis/redis.service";
import { OffensiveMatcher } from "../../core/text/offensive-matcher";
import { CompanyService } from "../company/company.service";
import { CompanyDirectoryService } from "../company/company-directory.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { NotificationsService } from "../notifications/notifications.service";
import { ReportsService } from "../reports/reports.service";
import { TalentService } from "../talent/talent.service";
import { ChatService, messageDto } from "./chat.service";

const CONTACT_SHARING_THRESHOLD = 3;
const OFFLINE_NOTIFY_WINDOW_SECONDS = 600;

@Injectable()
export class ChatProcessor implements OnModuleInit, OnModuleDestroy {
  private matcher?: Promise<OffensiveMatcher>;
  private subscriber?: ReturnType<RedisService["subscriber"]>;

  constructor(
    private readonly db: PrismaService,
    private readonly chat: ChatService,
    private readonly reports: ReportsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly redis: RedisService,
    private readonly registry: JobRegistry,
    private readonly company: CompanyService,
    private readonly directory: CompanyDirectoryService,
    private readonly talent: TalentService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.registry.register("chat.moderation", (data) =>
      this.moderate(String(data.messageId)),
    );
    this.registry.register("chat.reveal", async (data) => {
      if (data.status === "SELECTED")
        await this.chat.revealContacts(
          String(data.listingId),
          String(data.talentId),
        );
    });
    this.registry.register("refund.check", async (data) => {
      await this.chat.refundIfDue(String(data.threadId));
    });
    this.registry.register("refund.sweep", async () => {
      for (const threadId of await this.chat.dueRefunds())
        await this.chat.refundIfDue(threadId);
    });
    this.subscriber = this.redis.subscriber();
    this.subscriber.on("message", () => {
      this.matcher = undefined;
    });
    await this.subscriber
      .subscribe(CHANNELS.offensiveTermsChanged)
      .catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    await this.subscriber?.quit().catch(() => undefined);
  }

  private loadMatcher(): Promise<OffensiveMatcher> {
    this.matcher ??= this.db.offensiveTerm
      .findMany({
        where: { active: true },
        select: { term: true, match: true, severity: true },
      })
      .then((terms) => new OffensiveMatcher(terms));
    return this.matcher;
  }

  async moderate(messageId: string): Promise<void> {
    const message = await this.db.chatMessage.findUnique({
      where: { id: BigInt(messageId) },
      include: { thread: true },
    });
    if (!message || message.kind !== "TEXT" || message.moderation !== "CLEAN")
      return;
    if (message.ciphertext) {
      // Encrypted: nothing to scan (reports carry reporter-submitted text, ADR 0008).
      await this.notifyIfOffline(
        message.threadId,
        message.id.toString(),
        message.senderMemberId,
        message.thread,
        null,
      );
      return;
    }
    const hits = (await this.loadMatcher()).find(message.bodyMasked);
    const { thread } = message;

    await runInTransaction(async (tx) => {
      if (hits.length > 0) {
        await tx.chatMessage.update({
          where: { id: message.id },
          data: {
            moderation: "FLAGGED",
            bodyOriginalEnc:
              message.bodyOriginalEnc ?? encryptField(message.bodyMasked),
          },
        });
        await this.reports.createAutoFlag(tx, {
          targetType: "MESSAGE",
          targetId: message.id.toString(),
          targetMemberId: message.senderMemberId,
          reason: "ABUSIVE_LANGUAGE",
          details: `Matched ${hits.length} term(s), highest severity ${hits[0]?.severity}`,
        });
      }
      if (
        thread.maskHitsTotal >= CONTACT_SHARING_THRESHOLD &&
        !thread.contactFlaggedAt
      ) {
        const claimed = await tx.chatThread.updateMany({
          where: { id: thread.id, contactFlaggedAt: null },
          data: { contactFlaggedAt: new Date() },
        });
        if (claimed.count === 1) {
          await this.reports.createAutoFlag(tx, {
            targetType: "THREAD",
            targetId: thread.id,
            targetMemberId: message.senderMemberId,
            reason: "CONTACT_SHARING",
            details: `${thread.maskHitsTotal} masked contact attempts`,
          });
        }
      }
    });
    if (hits.length > 0) {
      this.realtime.emitToThread(thread.id, "message.updated", {
        ...messageDto(message),
        moderation: "FLAGGED",
      });
    }
    await this.notifyIfOffline(
      message.threadId,
      message.id.toString(),
      message.senderMemberId,
      thread,
      message.bodyMasked,
    );
  }

  private async notifyIfOffline(
    threadId: string,
    messageId: string,
    senderId: string | null,
    thread: {
      talentMemberId: string;
      companyId: string;
      talentId: string;
    },
    /** Null for encrypted messages: a generic notification without text. */
    preview: string | null,
  ): Promise<void> {
    if (!senderId) return;
    const fromTalent = senderId === thread.talentMemberId;
    const recipients = fromTalent
      ? await this.directory.activeMemberIds(thread.companyId)
      : [thread.talentMemberId];
    const senderName = !fromTalent
      ? ((await this.company.byId(thread.companyId))?.companyName ?? "")
      : ((await this.talent.byId(thread.talentId))?.displayName ?? "");
    await Promise.all(
      recipients.map(async (recipient) => {
        // Push still reaches the phone while only a web tab is open (Q-S4).
        if (await this.realtime.isOnline(recipient, "MOBILE")) return;
        const gate = await this.redis.cache.set(
          this.redis.key("chatnotify", threadId, recipient),
          "1",
          "EX",
          OFFLINE_NOTIFY_WINDOW_SECONDS,
          "NX",
        );
        if (gate !== "OK") return;
        await this.notifications.dispatch(
          preview === null
            ? notify(
                recipient,
                "chat.message_encrypted",
                { senderName },
                DEEP_LINKS.thread(threadId),
              )
            : notify(
                recipient,
                "chat.message",
                { senderName, preview: preview.slice(0, 80) },
                DEEP_LINKS.thread(threadId),
              ),
          `chat:${messageId}:${recipient}`,
        );
      }),
    );
  }
}
