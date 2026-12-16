/**
 * Account lifecycle jobs (M9):
 *  - deletion.execute (hourly): anonymise accounts past the 7-day grace
 *    period; orders, invoices, ledger and audit rows are kept (legal retention)
 *  - export.build: JSON archive in the private bucket + 7-day email link
 *  - minors.birthday (daily): tell guardians a profile can switch to adult mode
 *  - suspensions.lift (15 min): end timed suspensions
 */
import { templateEmail } from "../../shared/emails/job";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { I18nService } from "../../core/i18n/i18n.service";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { QueueService } from "../../core/queue/queue.service";
import { SessionService } from "../../core/session/session.service";
import Logger from "../../shared/utils/logger.util";
import { ChatService } from "../chat/chat.service";
import { CompanyService } from "../company/company.service";
import { MediaService } from "../media/media.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { NotificationsService } from "../notifications/notifications.service";
import { MemberModerationService } from "../safety/member-moderation.service";
import { SupportService } from "../support/support.service";
import { SocialConnectService } from "../talent/social-connect.service";
import { TalentService } from "../talent/talent.service";

const EXPORT_LINK_TTL_SECONDS = 7 * 86_400;

@Injectable()
export class LifecycleProcessor implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly chat: ChatService,
    private readonly media: MediaService,
    private readonly moderation: MemberModerationService,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxWriter,
    private readonly queues: QueueService,
    private readonly i18n: I18nService,
    private readonly registry: JobRegistry,
    private readonly notifications: NotificationsService,
    private readonly support: SupportService,
    private readonly social: SocialConnectService,
  ) {}

  onModuleInit(): void {
    this.registry.register("deletion.execute", () => this.executeDeletions());
    this.registry.register("export.build", (data) =>
      this.buildExport(String(data.memberId)),
    );
    this.registry.register("minors.birthday", () => this.minorsBirthday());
    this.registry.register("suspensions.lift", async () => {
      const lifted = await runInTransaction((tx) =>
        this.moderation.liftExpired(tx),
      );
      for (const memberId of lifted)
        await this.sessions.refreshMember(memberId);
    });
  }

  async executeDeletions(): Promise<number> {
    const due = await this.db.accountDeletionRequest.findMany({
      where: {
        scheduledFor: { lte: new Date() },
        cancelledAt: null,
        completedAt: null,
      },
      take: 100,
    });
    let done = 0;
    for (const request of due) {
      try {
        await this.anonymise(request.memberId);
        done += 1;
      } catch (error) {
        Logger.error("Account deletion failed", error, {
          memberId: request.memberId,
        });
      }
    }
    return done;
  }

  /** Idempotent: an already deleted member is only marked complete. */
  async anonymise(memberId: string): Promise<void> {
    const ownedMedia = await this.db.mediaAsset.findMany({
      where: {
        ownerMemberId: memberId,
        deletedAt: null,
        kind: { notIn: ["INVOICE_PDF"] },
      },
      select: { id: true },
    });
    await this.social.revokeAll(memberId);
    await runInTransaction(async (tx) => {
      const member = await tx.member.findUnique({ where: { id: memberId } });
      if (!member) return;
      if (member.status !== "DELETED") {
        if (member.status !== "PENDING_DELETION")
          throw new Error(`Unexpected status ${member.status}`);
        await this.talent.anonymise(tx, memberId);
        await this.company.anonymise(tx, memberId);
        await this.chat.purgeOriginals(tx, memberId);
        await this.support.purge(tx, memberId);
        await tx.device.deleteMany({ where: { memberId } });
        await tx.memberIdentity.deleteMany({ where: { memberId } });
        await tx.memberActivityDay.deleteMany({ where: { memberId } });
        // Member row first, then sessions: the lock order everyone else uses (T9).
        await tx.member.update({
          where: { id: memberId },
          data: {
            username: `deleted_${memberId.replace(/-/g, "").slice(0, 20)}`,
            email: null,
            phoneE164: null,
            firstName: "Deleted user",
            lastName: "",
            passwordHash: null,
            mfaTotpSecretEnc: null,
            mfaRecoveryHashes: [],
            mfaEnabledAt: null,
            mfaMethod: null,
            mfaFailedCount: 0,
            mfaLockLevel: 0,
            mfaLockedUntil: null,
            status: "DELETED",
            statusReason: "Deleted at the member's request",
            statusChangedAt: new Date(),
            deletedAt: new Date(),
            sessionVersion: { increment: 1 },
            authVersion: { increment: 1 },
          },
        });
        await tx.refreshToken.updateMany({
          where: { memberId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.mfaRecoveryCode.deleteMany({ where: { memberId } });
        // Reset and verification links must not outlive the account (S17).
        await tx.passwordResetToken.deleteMany({ where: { memberId } });
        await tx.emailVerificationToken.deleteMany({ where: { memberId } });
      }
      await tx.accountDeletionRequest.update({
        where: { memberId },
        data: { completedAt: new Date() },
      });
    });
    await this.media.purge(ownedMedia.map((m) => m.id));
    await this.sessions.revokeMember(memberId);
  }

  async buildExport(memberId: string): Promise<void> {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        username: true,
        email: true,
        phoneE164: true,
        firstName: true,
        lastName: true,
        accountType: true,
        locale: true,
        createdAt: true,
        status: true,
        talentProfile: { select: { id: true } },
        companyProfile: { select: { id: true } },
      },
    });
    if (!member || member.status === "DELETED") return;
    const talentId = member.talentProfile?.id;
    const companyId = member.companyProfile?.id;
    const [
      profile,
      consents,
      applications,
      listings,
      notifications,
      messages,
      supportMessages,
      ledger,
      orders,
    ] = await Promise.all([
      talentId
        ? this.talent.ownView(talentId)
        : companyId
          ? this.company
              .byId(companyId)
              .then((c) => (c ? this.company.dto(c) : null))
          : null,
      this.db.memberConsent.findMany({ where: { memberId } }),
      talentId
        ? this.db.application.findMany({
            where: { talentId },
            select: {
              id: true,
              listingId: true,
              status: true,
              pitch: true,
              createdAt: true,
            },
          })
        : [],
      companyId
        ? this.db.listing.findMany({
            where: { companyId },
            select: {
              id: true,
              type: true,
              status: true,
              title: true,
              description: true,
              createdAt: true,
            },
          })
        : [],
      this.db.notification.findMany({
        where: { memberId },
        select: { type: true, params: true, createdAt: true },
        take: 5_000,
      }),
      this.chat.exportMessages(memberId),
      this.support.exportMessages(memberId),
      companyId
        ? this.db.creditLedger.findMany({ where: { companyId }, take: 10_000 })
        : [],
      companyId
        ? this.db.order.findMany({ where: { companyId }, take: 5_000 })
        : [],
    ]);
    const archive = JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        member,
        profile,
        consents,
        applications,
        listings,
        notifications,
        messages,
        supportMessages,
        ledger,
        orders,
      },
      (_key, value) => (typeof value === "bigint" ? value.toString() : value),
      2,
    );
    const file = await this.media.storeSystemFile({
      ownerMemberId: memberId,
      kind: "DATA_EXPORT",
      mime: "application/json",
      body: Buffer.from(archive, "utf8"),
      fileName: `data-export-${new Date().toISOString().slice(0, 10)}.json`,
    });
    const url = await this.media.downloadUrl(file.id, EXPORT_LINK_TTL_SECONDS);
    if (member.email && url) {
      await this.queues.add(
        "email.send",
        templateEmail(
          "account_status",
          member.email,
          {
            title: this.i18n.t(
              "emails.export_ready.subject",
              {},
              member.locale,
            ),
            paragraphs: [
              this.i18n.t("emails.export_ready.body", {}, member.locale),
            ],
            ctaLabel: this.i18n.t("emails.export_ready.cta", {}, member.locale),
          },
          // The signed download link is a bearer URL: encrypted in the queue.
          { locale: member.locale, secrets: { link: url } },
        ),
      );
    }
    await runInTransaction((tx) =>
      this.outbox.add(tx, {
        type: "account.export_ready",
        aggregateType: "member",
        aggregateId: memberId,
        notify: [
          notify(memberId, "account.export_ready", {}, DEEP_LINKS.profile()),
        ],
      }),
    );
  }

  async minorsBirthday(): Promise<number> {
    const adults = await this.talent.minorsTurnedAdult();
    for (const { memberId, id } of adults) {
      // Sent once per profile; the daily rerun is deduplicated.
      await this.notifications.dispatch(
        notify(memberId, "account.adult_handover", {}, DEEP_LINKS.profile()),
        `adult-handover:${id}`,
      );
    }
    return adults.length;
  }
}
