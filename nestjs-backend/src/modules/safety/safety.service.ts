/**
 * Member safety: reports (with target resolution and BOLA checks), blocks
 * (which close shared chats), and the staff review flow for reports.
 */
import { Injectable, Optional } from "@nestjs/common";
import type {
  ReportResolution,
  ReportSource,
  ReportTargetType,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { AuditWriter } from "../../core/audit/audit.writer";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import {
  ADMIN_QUEUE_ROOM,
  RealtimeService,
} from "../../core/realtime/realtime.service";
import { maskOptional } from "../../core/text/contact-masker";
import { BlocksService } from "../blocks/blocks.service";
import { ChatService } from "../chat/chat.service";
import { CompanyService } from "../company/company.service";
import { ListingsService } from "../listings/listings.service";
import { notify } from "../notifications/notification-types";
import { ReportsService, reportDto } from "../reports/reports.service";
import { TalentService } from "../talent/talent.service";
import type {
  AdminReportsQuery,
  CreateReportDto,
  ResolveDto,
} from "./dto/safety.dto";
import {
  MemberModerationService,
  type StaffActor,
} from "./member-moderation.service";
import { ReportQueueService } from "./report-queue.service";

const RESOLUTION: Record<ResolveDto["action"], ReportResolution> = {
  DISMISS: "DISMISSED",
  WARN: "WARNED",
  SUSPEND: "SUSPENDED",
  BLOCK: "BLOCKED",
  REMOVE_LISTING: "LISTING_REMOVED",
  REMOVE_MESSAGE: "MESSAGE_REMOVED",
};

@Injectable()
export class SafetyService {
  constructor(
    private readonly db: PrismaService,
    private readonly reports: ReportsService,
    private readonly blocks: BlocksService,
    private readonly chat: ChatService,
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly moderation: MemberModerationService,
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
    private readonly reportQueue: ReportQueueService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  /** Normalises the target and finds the responsible member. */
  private async resolveTarget(
    reporter: AuthUser,
    input: CreateReportDto,
  ): Promise<{
    targetType: ReportTargetType;
    targetId: string;
    memberId: string | null;
    source: ReportSource;
    evidenceEnc?: string | null;
  }> {
    switch (input.targetType) {
      case "MEMBER": {
        const member = await this.db.member.findFirst({
          where: { id: input.targetId, role: "member" },
          select: { id: true },
        });
        if (!member) throw new DomainError("NOT_FOUND");
        return {
          targetType: "MEMBER",
          targetId: member.id,
          memberId: member.id,
          source: "PROFILE",
        };
      }
      case "TALENT": {
        const memberId = await this.talent.memberIdFor(input.targetId);
        if (!memberId) throw new DomainError("NOT_FOUND");
        return {
          targetType: "MEMBER",
          targetId: memberId,
          memberId,
          source: "PROFILE",
        };
      }
      case "COMPANY": {
        const company = await this.company.byId(input.targetId);
        if (!company) throw new DomainError("NOT_FOUND");
        return {
          targetType: "MEMBER",
          targetId: company.memberId,
          memberId: company.memberId,
          source: "PROFILE",
        };
      }
      case "LISTING": {
        const listing = await this.listings.load(input.targetId);
        const company = await this.company.byId(listing.companyId);
        return {
          targetType: "LISTING",
          targetId: listing.id,
          memberId: company?.memberId ?? null,
          source: "LISTING",
        };
      }
      default: {
        const target = await this.chat.reportTarget(
          reporter,
          input.targetType,
          input.targetId,
        );
        return {
          targetType: input.targetType,
          targetId: input.targetId,
          memberId: target.memberId,
          source: "CHAT",
          evidenceEnc: await this.chat.reportEvidence(
            target.threadId,
            input.evidence,
          ),
        };
      }
    }
  }

  async report(user: AuthUser, input: CreateReportDto) {
    const target = await this.resolveTarget(user, input);
    if (target.memberId === user.id)
      throw new DomainError("CANNOT_TARGET_SELF");
    const report = await runInTransaction((tx) =>
      this.reports.create(tx, {
        reporterMemberId: user.id,
        source: target.source,
        targetType: target.targetType,
        targetId: target.targetId,
        targetMemberId: target.memberId,
        reason: input.reason,
        details: maskOptional(input.details) ?? null,
        evidenceEnc: target.evidenceEnc ?? null,
      }),
    );
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "reports",
    });
    return reportDto(report);
  }

  async block(user: AuthUser, memberId: string) {
    const result = await this.blocks.block(user.id, memberId);
    await this.chat.closeThreadsBetween(user.id, memberId);
    return { memberId, blocked: true, created: result.created };
  }

  // ------------------------------------------------------------------ staff

  async adminList(query: AdminReportsQuery) {
    return this.reportQueue.list(query);
  }

  private async loadReport(reportId: string) {
    const report = await this.db.report.findUnique({ where: { id: reportId } });
    if (!report) throw new DomainError("NOT_FOUND");
    return report;
  }

  /** Report with target summary and (for chat reports) decrypted context; access is audited. */
  async adminDetail(actor: StaffActor, reportId: string) {
    const report = await this.loadReport(reportId);
    const memberRow = report.targetMemberId
      ? await this.db.member.findUnique({
          where: { id: report.targetMemberId },
          select: {
            id: true,
            role: true,
            accountType: true,
            status: true,
            statusReason: true,
            firstName: true,
            lastName: true,
            username: true,
            createdAt: true,
            talentProfile: { select: { displayName: true } },
            companyProfile: { select: { companyName: true } },
          },
        })
      : null;
    const member = memberRow
      ? {
          id: memberRow.id,
          role: memberRow.role,
          accountType: memberRow.accountType,
          status: memberRow.status,
          statusReason: memberRow.statusReason,
          firstName: memberRow.firstName,
          username: memberRow.username,
          name:
            memberRow.talentProfile?.displayName ||
            memberRow.companyProfile?.companyName ||
            [memberRow.firstName, memberRow.lastName]
              .filter(Boolean)
              .join(" ") ||
            memberRow.username,
          createdAt: memberRow.createdAt,
        }
      : null;
    const reporterRow = report.reporterMemberId
      ? await this.db.member.findUnique({
          where: { id: report.reporterMemberId },
          select: {
            id: true,
            role: true,
            accountType: true,
            firstName: true,
            lastName: true,
            username: true,
            talentProfile: { select: { displayName: true } },
            companyProfile: { select: { companyName: true } },
          },
        })
      : null;
    const reporter = reporterRow
      ? {
          id: reporterRow.id,
          role: reporterRow.role,
          accountType: reporterRow.accountType,
          name:
            reporterRow.talentProfile?.displayName ||
            reporterRow.companyProfile?.companyName ||
            [reporterRow.firstName, reporterRow.lastName]
              .filter(Boolean)
              .join(" ") ||
            reporterRow.username,
        }
      : null;
    const listing =
      report.targetType === "LISTING"
        ? await this.listings.adminDetail(report.targetId).catch(() => null)
        : null;
    const context =
      report.targetType === "MESSAGE" || report.targetType === "THREAD"
        ? await this.chat.moderationContext(
            report.targetType,
            report.targetId,
            report.evidenceEnc,
          )
        : null;
    const history = report.targetMemberId
      ? await this.db.report.count({
          where: {
            targetMemberId: report.targetMemberId,
            NOT: { id: report.id },
          },
        })
      : 0;
    await runInTransaction((tx) =>
      this.audit.write(tx, actor, {
        action: context ? "reports.context.read" : "reports.read",
        entityType: "report",
        entityId: reportId,
        after: context
          ? { threadId: context.threadId, messages: context.messages.length }
          : undefined,
      }),
    );
    return {
      report: {
        ...reportDto(report),
        reporterMemberId: report.reporterMemberId,
        targetMemberId: report.targetMemberId,
        assignedTo: report.assignedTo,
        resolutionNote: report.resolutionNote,
      },
      reporter,
      member,
      listing,
      context,
      priorReports: history,
    };
  }

  async assign(actor: StaffActor, reportId: string, assigneeId?: string) {
    const assignee = assigneeId ?? actor.user.id;
    const staff = await this.db.member.findFirst({
      where: {
        id: assignee,
        role: { in: ["Admin", "Support"] },
        status: "ACTIVE",
      },
    });
    if (!staff)
      throw new DomainError("VALIDATION_ERROR", {
        assigneeId: "Assign to an active staff member",
      });
    await runInTransaction(async (tx) => {
      const updated = await tx.report.updateMany({
        where: { id: reportId, status: { not: "RESOLVED" } },
        data: { assignedTo: assignee },
      });
      if (updated.count !== 1) throw new DomainError("INVALID_TRANSITION");
      await this.audit.write(tx, actor, {
        action: "report.assign",
        entityType: "report",
        entityId: reportId,
        after: { assignedTo: assignee },
      });
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "reports",
    });
    return reportDto(await this.loadReport(reportId));
  }

  async start(actor: StaffActor, reportId: string) {
    await runInTransaction(async (tx) => {
      const updated = await tx.report.updateMany({
        where: { id: reportId, status: "OPEN" },
        data: { status: "IN_REVIEW", assignedTo: actor.user.id },
      });
      if (updated.count !== 1) throw new DomainError("INVALID_TRANSITION");
      await this.audit.write(tx, actor, {
        action: "report.start",
        entityType: "report",
        entityId: reportId,
        after: { status: "IN_REVIEW" },
      });
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "reports",
    });
    return reportDto(await this.loadReport(reportId));
  }

  async resolve(actor: StaffActor, reportId: string, input: ResolveDto) {
    const report = await this.loadReport(reportId);
    if (report.status === "RESOLVED")
      throw new DomainError("INVALID_TRANSITION");
    const needsMember = ["WARN", "SUSPEND", "BLOCK"].includes(input.action);
    if (needsMember && !report.targetMemberId)
      throw new DomainError("VALIDATION_ERROR", {
        action: "This report has no member to act on",
      });
    if (input.action === "REMOVE_LISTING" && report.targetType !== "LISTING")
      throw new DomainError("VALIDATION_ERROR", {
        action: "Not a listing report",
      });
    if (input.action === "REMOVE_MESSAGE" && report.targetType !== "MESSAGE")
      throw new DomainError("VALIDATION_ERROR", {
        action: "Not a message report",
      });

    // Listing removal has its own transaction, audit row and notification.
    if (input.action === "REMOVE_LISTING")
      await this.listings.remove(actor, report.targetId, input.note);

    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one branch per moderation action inside one transaction
    await runInTransaction(async (tx) => {
      const claimed = await tx.report.updateMany({
        where: { id: reportId, status: { not: "RESOLVED" } },
        data: {
          status: "RESOLVED",
          resolution: RESOLUTION[input.action],
          resolutionNote: input.note,
          resolvedAt: new Date(),
          assignedTo: report.assignedTo ?? actor.user.id,
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const memberId = report.targetMemberId as string;
      if (input.action === "WARN")
        await this.moderation.warn(actor, memberId, input.note, reportId, tx);
      if (input.action === "SUSPEND" || input.action === "BLOCK") {
        await this.moderation.setStatus(
          actor,
          memberId,
          input.action === "SUSPEND" ? "SUSPENDED" : "BLOCKED",
          input.note,
          {
            days: input.suspendDays,
            reportId,
            tx,
          },
        );
      }
      if (input.action === "REMOVE_MESSAGE")
        await this.chat.removeMessage(tx, report.targetId);
      if (input.action === "DISMISS" || input.action === "REMOVE_MESSAGE") {
        await tx.moderationAction.create({
          data: {
            actorMemberId: actor.user.id,
            action: input.action,
            targetType: report.targetType,
            targetId: report.targetId,
            reportId,
            reason: input.note,
          },
        });
      }
      await this.audit.write(tx, actor, {
        action: "report.resolve",
        entityType: "report",
        entityId: reportId,
        before: { status: report.status },
        after: { status: "RESOLVED", resolution: RESOLUTION[input.action] },
        reason: input.note,
      });
      await this.outbox.add(tx, {
        type: "report.resolved",
        aggregateType: "report",
        aggregateId: reportId,
        notify: report.reporterMemberId
          ? [notify(report.reporterMemberId, "report.resolved")]
          : [],
      });
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "reports",
    });
    return reportDto(await this.loadReport(reportId));
  }
}
