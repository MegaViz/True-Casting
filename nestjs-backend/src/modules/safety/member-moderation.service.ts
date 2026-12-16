/**
 * Staff actions on members: warn, suspend (optionally timed), block,
 * reactivate, revoke sessions. Every action writes moderation_actions +
 * audit_logs in one transaction and notifies the member with the reason.
 * Suspension and blocking bump sessionVersion and drop live sockets (A4).
 */
import { Injectable } from "@nestjs/common";
import type { MemberStatus, ModerationActionKind } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { runInTransaction, type Tx } from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";
import { notify } from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";

export type StaffActor = AuditActor & { user: AuthUser };

@Injectable()
export class MemberModerationService {
  constructor(
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
    private readonly sessions: SessionService,
    private readonly talent: TalentService,
  ) {}

  private async target(tx: Tx, actor: StaffActor, memberId: string) {
    const member = await tx.member.findUnique({ where: { id: memberId } });
    if (!member || member.status === "DELETED")
      throw new DomainError("NOT_FOUND");
    if (member.id === actor.user.id)
      throw new DomainError("CANNOT_MODIFY_SELF");
    // Support may not act on staff accounts; Admin may (team management has its own endpoints).
    if (member.role !== "member" && actor.user.role !== "Admin")
      throw new DomainError("FORBIDDEN");
    return member;
  }

  private async record(
    tx: Tx,
    actor: StaffActor,
    input: {
      memberId: string;
      action: ModerationActionKind;
      reason: string;
      reportId?: string;
      expiresAt?: Date | null;
      before: unknown;
      after: unknown;
    },
  ) {
    await tx.moderationAction.create({
      data: {
        actorMemberId: actor.user.id,
        action: input.action,
        targetType: "MEMBER",
        targetId: input.memberId,
        reportId: input.reportId ?? null,
        reason: input.reason,
        expiresAt: input.expiresAt ?? null,
      },
    });
    await this.audit.write(tx, actor, {
      action: `member.${input.action.toLowerCase()}`,
      entityType: "member",
      entityId: input.memberId,
      before: input.before,
      after: input.after,
      reason: input.reason,
    });
  }

  async warn(
    actor: StaffActor,
    memberId: string,
    reason: string,
    reportId?: string,
    tx?: Tx,
  ) {
    const run = async (client: Tx) => {
      await this.target(client, actor, memberId);
      await this.record(client, actor, {
        memberId,
        action: "WARN",
        reason,
        reportId,
        before: null,
        after: { warned: true },
      });
      await this.outbox.add(client, {
        type: "member.warned",
        aggregateType: "member",
        aggregateId: memberId,
        notify: [notify(memberId, "account.warned", { reason })],
      });
    };
    return tx ? run(tx) : runInTransaction(run);
  }

  /** Changes status; `days` makes a suspension timed (auto-lifted by `suspensions.lift`). */
  async setStatus(
    actor: StaffActor,
    memberId: string,
    status: Extract<MemberStatus, "ACTIVE" | "SUSPENDED" | "BLOCKED">,
    reason: string,
    options: { days?: number; reportId?: string; tx?: Tx } = {},
  ) {
    const until =
      status === "SUSPENDED" && options.days
        ? new Date(Date.now() + options.days * 86_400_000)
        : null;
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: status change, side effects and audit stay in one transaction
    const run = async (tx: Tx) => {
      const member = await this.target(tx, actor, memberId);
      if (status === "ACTIVE" && member.status === "ACTIVE")
        throw new DomainError("INVALID_TRANSITION");
      if (member.status === "PENDING_DELETION" && status !== "BLOCKED")
        throw new DomainError("INVALID_TRANSITION");
      await tx.member.update({
        where: { id: memberId },
        data: {
          status,
          statusReason: status === "ACTIVE" ? null : reason,
          statusChangedAt: new Date(),
          statusChangedBy: actor.user.id,
          suspendedUntil: until,
          ...(status !== "ACTIVE" ? { sessionVersion: { increment: 1 } } : {}),
        },
      });
      if (status === "BLOCKED") {
        await tx.refreshToken.updateMany({
          where: { memberId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.talent.applyMemberStatus(tx, memberId, status);
      const action: ModerationActionKind =
        status === "ACTIVE"
          ? "REACTIVATE"
          : status === "SUSPENDED"
            ? "SUSPEND"
            : "BLOCK";
      await this.record(tx, actor, {
        memberId,
        action,
        reason,
        reportId: options.reportId,
        expiresAt: until,
        before: { status: member.status },
        after: { status, suspendedUntil: until },
      });
      const type =
        status === "ACTIVE"
          ? "account.reactivated"
          : status === "SUSPENDED"
            ? "account.suspended"
            : "account.blocked";
      await this.outbox.add(tx, {
        type: "member.status_changed",
        aggregateType: "member",
        aggregateId: memberId,
        payload: { status },
        notify: [notify(memberId, type, { reason })],
      });
    };
    if (options.tx) await run(options.tx);
    else await runInTransaction(run);
    if (status === "ACTIVE") await this.sessions.refreshMember(memberId);
    else await this.sessions.revokeMember(memberId);
    return { memberId, status, suspendedUntil: until };
  }

  async revokeSessions(actor: StaffActor, memberId: string, reason: string) {
    await runInTransaction(async (tx) => {
      await this.target(tx, actor, memberId);
      await tx.member.update({
        where: { id: memberId },
        data: { sessionVersion: { increment: 1 } },
      });
      await tx.refreshToken.updateMany({
        where: { memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.write(tx, actor, {
        action: "member.revoke_sessions",
        entityType: "member",
        entityId: memberId,
        reason,
      });
    });
    await this.sessions.revokeMember(memberId);
    return { memberId, revoked: true };
  }

  /** System lift of expired timed suspensions (no staff actor). */
  async liftExpired(tx: Tx): Promise<string[]> {
    const due = await tx.member.findMany({
      where: { status: "SUSPENDED", suspendedUntil: { lte: new Date() } },
      select: { id: true },
      take: 500,
    });
    for (const { id } of due) {
      await tx.member.update({
        where: { id },
        data: {
          status: "ACTIVE",
          statusReason: null,
          suspendedUntil: null,
          statusChangedAt: new Date(),
        },
      });
      await this.audit.write(
        tx,
        { user: null },
        {
          action: "member.suspension_expired",
          entityType: "member",
          entityId: id,
        },
      );
      await this.outbox.add(tx, {
        type: "member.status_changed",
        aggregateType: "member",
        aggregateId: id,
        payload: { status: "ACTIVE" },
        notify: [notify(id, "account.reactivated")],
      });
    }
    return due.map((d) => d.id);
  }
}
