/** ID of a company's representative: optional, reviewed by staff, unlocks nothing. */
import { Injectable, Optional } from "@nestjs/common";
import type { CompanyRepresentativeId } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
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
import { staffWithPermission } from "../admin/staff-directory";
import { MediaService } from "../media/media.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import type { RepresentativeIdDto } from "./dto/verification.dto";

const dto = (row: CompanyRepresentativeId) => ({
  id: row.id,
  docType: row.docType,
  idLast4: row.idLast4,
  status: row.status,
  reason: row.reason,
  submittedAt: row.submittedAt,
  reviewedAt: row.reviewedAt,
});

@Injectable()
export class RepresentativeIdService {
  constructor(
    private readonly db: PrismaService,
    private readonly media: MediaService,
    private readonly outbox: OutboxWriter,
    private readonly audit: AuditWriter,
    @Optional() private readonly realtime?: RealtimeService,
  ) {}

  async latest(user: AuthUser) {
    const row = await this.db.companyRepresentativeId.findFirst({
      where: { companyId: user.companyId as string },
      orderBy: { submittedAt: "desc" },
    });
    return row ? dto(row) : null;
  }

  async submit(user: AuthUser, input: RepresentativeIdDto) {
    const companyId = user.companyId as string;
    await this.media.assertUsable(user.id, [input.docMediaId], ["KYC_DOC"]);
    const row = await runInTransaction(async (tx) => {
      const open = await tx.companyRepresentativeId.findFirst({
        where: { companyId, status: { in: ["PENDING", "APPROVED"] } },
      });
      if (open)
        throw new DomainError(
          open.status === "PENDING"
            ? "VERIFICATION_ALREADY_OPEN"
            : "ALREADY_VERIFIED",
        );
      const created = await tx.companyRepresentativeId.create({
        data: {
          companyId,
          docType: input.docType,
          idLast4: input.idLast4.toUpperCase(),
          docMediaId: input.docMediaId,
        },
        include: { company: { select: { companyName: true } } },
      });
      const staff = await staffWithPermission(tx, "verifications.review");
      await this.outbox.add(tx, {
        type: "company.verification_submitted",
        aggregateType: "company_representative_id",
        aggregateId: created.id,
        notify: staff.map((memberId) =>
          notify(
            memberId,
            "admin.company_verification",
            { companyName: created.company.companyName },
            DEEP_LINKS.adminQueue("representatives"),
          ),
        ),
      });
      return created;
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return dto(row);
  }

  async decide(
    actor: AuditActor & { user: AuthUser },
    id: string,
    decision: "APPROVED" | "REJECTED",
    reason?: string,
  ) {
    const row = await runInTransaction(async (tx) => {
      const current = await tx.companyRepresentativeId.findUnique({
        where: { id },
        include: { company: { select: { memberId: true } } },
      });
      if (!current) throw new DomainError("NOT_FOUND");
      const claimed = await tx.companyRepresentativeId.updateMany({
        where: { id, status: "PENDING" },
        data: {
          status: decision,
          reason: reason ?? null,
          reviewedBy: actor.user.id,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const approved = decision === "APPROVED";
      await this.audit.write(tx, actor, {
        action: `verification.representative.${approved ? "approve" : "reject"}`,
        entityType: "company_representative_id",
        entityId: id,
        before: { status: current.status },
        after: { status: decision },
        reason,
      });
      await this.outbox.add(tx, {
        type: "company.verification_decided",
        aggregateType: "company_representative_id",
        aggregateId: id,
        notify: [
          notify(
            current.company.memberId,
            approved ? "company.rep_id_approved" : "company.rep_id_rejected",
            { reason: reason ?? null },
            DEEP_LINKS.profile(),
          ),
        ],
      });
      return tx.companyRepresentativeId.findUniqueOrThrow({ where: { id } });
    });
    this.realtime?.emitToRoom(ADMIN_QUEUE_ROOM, "admin.queue", {
      queue: "verifications",
    });
    return dto(row);
  }
}
