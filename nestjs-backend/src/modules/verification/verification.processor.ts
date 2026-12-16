/**
 * Verification schedules:
 *  - verification.sla (30 min): company requests waiting > 20 h alert staff once
 *  - kyc.retention (daily): document images deleted 30 days after a decision
 *    (metadata kept)
 */
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { MediaService } from "../media/media.service";
import { staffWithPermission } from "../admin/staff-directory";
import { DEEP_LINKS, notify } from "../notifications/notification-types";

const SLA_ALERT_HOURS = 20;
export const DOCUMENT_RETENTION_DAYS = 30;

@Injectable()
export class VerificationProcessor implements OnModuleInit {
  constructor(
    private readonly db: PrismaService,
    private readonly outbox: OutboxWriter,
    private readonly media: MediaService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("verification.sla", () => this.slaAlerts());
    this.registry.register("kyc.retention", () => this.purgeDocuments());
  }

  async slaAlerts(): Promise<void> {
    const cutoff = new Date(Date.now() - SLA_ALERT_HOURS * 3_600_000);
    await runInTransaction(async (tx) => {
      const overdue = await tx.companyVerification.findMany({
        where: {
          status: "UNDER_REVIEW",
          submittedAt: { lt: cutoff },
          slaAlertedAt: null,
        },
        select: { id: true },
        take: 200,
      });
      if (overdue.length === 0) return;
      await tx.companyVerification.updateMany({
        where: { id: { in: overdue.map((o) => o.id) } },
        data: { slaAlertedAt: new Date() },
      });
      const staff = await staffWithPermission(tx, "verifications.review");
      await this.outbox.add(tx, {
        type: "company.verification_submitted",
        aggregateType: "verification_sla",
        aggregateId: overdue[0]!.id,
        payload: { overdue: overdue.length },
        notify: staff.map((memberId) =>
          notify(
            memberId,
            "admin.verification_sla",
            { count: overdue.length },
            DEEP_LINKS.adminQueue("companies"),
          ),
        ),
      });
    });
  }

  async purgeDocuments(): Promise<void> {
    const cutoff = new Date(Date.now() - DOCUMENT_RETENTION_DAYS * 86_400_000);
    const kyc = await this.db.kycSubmission.findMany({
      where: {
        status: { in: ["APPROVED", "REJECTED"] },
        reviewedAt: { lt: cutoff },
        documentsPurgedAt: null,
      },
      select: { id: true, docMediaIds: true, selfieMediaId: true },
      take: 500,
    });
    for (const row of kyc) {
      await this.media.purge(
        [...row.docMediaIds, row.selfieMediaId].filter((v): v is string =>
          Boolean(v),
        ),
      );
      await this.db.kycSubmission.update({
        where: { id: row.id },
        data: { documentsPurgedAt: new Date() },
      });
    }
    const companies = await this.db.companyVerification.findMany({
      where: {
        status: { in: ["VERIFIED", "REJECTED"] },
        reviewedAt: { lt: cutoff },
        documentsPurgedAt: null,
      },
      select: { id: true, documentMediaIds: true },
      take: 500,
    });
    for (const row of companies) {
      await this.media.purge(row.documentMediaIds);
      await this.db.companyVerification.update({
        where: { id: row.id },
        data: { documentsPurgedAt: new Date() },
      });
    }
    const representatives = await this.db.companyRepresentativeId.findMany({
      where: {
        status: { in: ["APPROVED", "REJECTED"] },
        reviewedAt: { lt: cutoff },
        documentsPurgedAt: null,
      },
      select: { id: true, docMediaId: true },
      take: 500,
    });
    for (const row of representatives) {
      await this.media.purge([row.docMediaId]);
      await this.db.companyRepresentativeId.update({
        where: { id: row.id },
        data: { documentsPurgedAt: new Date() },
      });
    }
  }
}
