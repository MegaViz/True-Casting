/**
 * Reports by members and automatic flags (offensive language, repeated
 * contact sharing). One open report per reporter and target (partial unique
 * index); MINOR_SAFETY reports are priority 0.
 */
import { Injectable } from "@nestjs/common";
import type {
  Report,
  ReportReason,
  ReportSource,
  ReportTargetType,
} from "@prisma/client";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { PrismaService, type Tx } from "../../core/prisma/prisma.service";
import { staffWithPermission } from "../admin/staff-directory";
import { DEEP_LINKS, notify } from "../notifications/notification-types";

export interface NewReport {
  reporterMemberId: string | null;
  source: ReportSource;
  targetType: ReportTargetType;
  targetId: string;
  targetMemberId: string | null;
  reason: ReportReason;
  details?: string | null;
  /** Reporter-submitted plaintext of encrypted messages, already field-encrypted. */
  evidenceEnc?: string | null;
}

export const priorityFor = (reason: ReportReason): number =>
  reason === "MINOR_SAFETY"
    ? 0
    : ["HARASSMENT", "SCAM", "NUDITY_SEXUAL", "ABUSIVE_LANGUAGE"].includes(
          reason,
        )
      ? 1
      : 2;

export const reportDto = (row: Report) => ({
  id: row.id,
  source: row.source,
  targetType: row.targetType,
  targetId: row.targetId,
  reason: row.reason,
  details: row.details,
  priority: row.priority,
  status: row.status,
  resolution: row.resolution,
  createdAt: row.createdAt,
  resolvedAt: row.resolvedAt,
});

/** P0 and P1 alert staff at once. */
const HIGH_PRIORITY = 1;

@Injectable()
export class ReportsService {
  constructor(
    private readonly db: PrismaService,
    private readonly outbox: OutboxWriter,
  ) {}

  async create(tx: Tx, input: NewReport): Promise<Report> {
    const report = await tx.report.create({
      data: {
        reporterMemberId: input.reporterMemberId,
        source: input.source,
        targetType: input.targetType,
        targetId: input.targetId,
        targetMemberId: input.targetMemberId,
        reason: input.reason,
        details: input.details ?? null,
        evidenceEnc: input.evidenceEnc ?? null,
        priority: priorityFor(input.reason),
      },
    });
    await this.outbox.add(tx, {
      type: "report.created",
      aggregateType: "report",
      aggregateId: report.id,
      payload: { priority: report.priority, source: report.source },
      notify:
        report.priority <= HIGH_PRIORITY
          ? (await staffWithPermission(tx, "reports.resolve")).map((memberId) =>
              notify(
                memberId,
                "admin.report_high_priority",
                { reason: report.reason.toLowerCase().replace(/_/g, " ") },
                DEEP_LINKS.admin("reports", report.id),
              ),
            )
          : [],
    });
    return report;
  }

  /** Auto-flags skip the per-reporter uniqueness; avoid duplicates per open target. */
  async createAutoFlag(
    tx: Tx,
    input: Omit<NewReport, "reporterMemberId" | "source">,
  ): Promise<Report | null> {
    const open = await tx.report.findFirst({
      where: {
        source: "AUTO_FLAG",
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        status: { not: "RESOLVED" },
      },
      select: { id: true },
    });
    if (open) return null;
    return this.create(tx, {
      ...input,
      reporterMemberId: null,
      source: "AUTO_FLAG",
    });
  }

  async mine(memberId: string, cursor: string | undefined, limit: number) {
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const rows = await this.db.report.findMany({
      where: {
        reporterMemberId: memberId,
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
    return toPage(rows, limit, reportDto, (row) => ({
      at: row.createdAt.toISOString(),
      id: row.id,
    }));
  }
}
