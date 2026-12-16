/**
 * Super Admin controls over two-factor authentication: the staff policy, and
 * resetting 2FA for someone who lost their device and codes (D8). Nobody resets
 * their own. The target's password is replaced by a random one first, so someone
 * holding the old password cannot enrol their own device before the owner does.
 */
import { templateEmail } from "../../shared/emails/job";
import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { Member } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { envConfig } from "../../config/env.validation";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { SecurityPolicyService } from "../../core/config/security-policy.service";
import { DomainError } from "../../core/errors/domain-error";
import { I18nService } from "../../core/i18n/i18n.service";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { QueueService } from "../../core/queue/queue.service";
import { SessionService } from "../../core/session/session.service";
import { hashPassword } from "../../shared/utils/password.util";
import { AuthService } from "../auth/auth.service";
import {
  type AuthEventContext,
  AuthEventsService,
} from "../auth/events/auth-events.service";
import type { SecurityPolicy } from "../auth/mfa/mfa.rules";

type Actor = AuditActor & { user: AuthUser };

@Injectable()
export class AdminSecurityService {
  constructor(
    private readonly db: PrismaService,
    private readonly policy: SecurityPolicyService,
    private readonly audit: AuditWriter,
    private readonly events: AuthEventsService,
    private readonly sessions: SessionService,
    private readonly auth: AuthService,
    private readonly queues: QueueService,
    private readonly i18n: I18nService,
  ) {}

  async getPolicy() {
    const policy = await this.policy.get();
    return {
      ...policy,
      /** The environment forces 2FA for all staff; the panel can only tighten it. */
      envForced: envConfig.STAFF_MFA_REQUIRED,
    };
  }

  async setPolicy(actor: Actor, next: SecurityPolicy, ctx: AuthEventContext) {
    const before = await this.policy.get();
    await runInTransaction(async (tx) => {
      await this.audit.write(tx, actor, {
        action: "security_policy.update",
        entityType: "app_config",
        entityId: "security_policy",
        before,
        after: next,
      });
      await this.events.record(tx, "policy.changed", {
        member: actor.user,
        ctx,
        detail: { superAdminMfaRequired: next.superAdminMfaRequired },
      });
    });
    await this.policy.set(next, actor.user.id);
    const admins = await this.db.member.findMany({
      where: { role: "Admin", status: "ACTIVE" },
      select: { id: true, email: true, locale: true },
    });
    // Admin snapshots reload, so an unenrolled Super Admin is sent to enrolment on the next request.
    await Promise.all(admins.map((a) => this.sessions.refreshMember(a.id)));
    if (before.superAdminMfaRequired !== next.superAdminMfaRequired)
      await this.notify(admins, "security_policy");
    return this.getPolicy();
  }

  /**
   * `scope` "staff": a staff target (needs `team.manage`, checked by the route).
   * `scope` "member": a member target (Super Admin only).
   */
  async resetMfa(
    actor: Actor,
    targetId: string,
    reason: string,
    scope: "staff" | "member",
    ctx: AuthEventContext,
  ) {
    if (targetId === actor.user.id)
      throw new DomainError(
        "FORBIDDEN",
        undefined,
        "You cannot reset your own two-factor",
      );
    const target = await this.db.member.findUnique({ where: { id: targetId } });
    if (!target || (target.role === "member") !== (scope === "member"))
      throw new DomainError("NOT_FOUND");
    // Random bytes nobody knows; the owner chooses a new password through the reset link.
    const randomHash = target.passwordHash
      ? await hashPassword(crypto.randomBytes(32).toString("hex"))
      : null;

    await runInTransaction(async (tx) => {
      // Member row first (T9).
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${targetId}::uuid FOR UPDATE`;
      const before = await tx.member.findUniqueOrThrow({
        where: { id: targetId },
        select: { mfaMethod: true, mfaEnabledAt: true },
      });
      await tx.member.update({
        where: { id: targetId },
        data: {
          mfaMethod: null,
          mfaTotpSecretEnc: null,
          mfaEnabledAt: null,
          mfaLastTimeStep: null,
          mfaRecoveryHashes: [],
          mfaFailedCount: 0,
          mfaLockLevel: 0,
          mfaLockedUntil: null,
          sessionVersion: { increment: 1 },
          authVersion: { increment: 1 },
          ...(randomHash
            ? { passwordHash: randomHash, passwordChangedAt: new Date() }
            : {}),
        },
      });
      await tx.mfaRecoveryCode.deleteMany({ where: { memberId: targetId } });
      await tx.refreshToken.updateMany({
        where: { memberId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.passwordResetToken.deleteMany({
        where: { memberId: targetId, usedAt: null },
      });
      await this.audit.write(tx, actor, {
        action: "mfa.admin_reset",
        entityType: "member",
        entityId: targetId,
        before: {
          method: before.mfaMethod ?? (before.mfaEnabledAt ? "TOTP" : null),
        },
        after: { method: null, passwordReplaced: randomHash !== null },
        reason,
      });
      await this.events.record(tx, "mfa.admin_reset", {
        member: target,
        ctx,
        detail: { by: actor.user.id },
      });
    });
    await this.sessions.revokeMember(targetId);

    if (target.email)
      await this.queues.add(
        "auth.email",
        templateEmail(
          "security_alert",
          target.email,
          { variant: "mfa_reset", occurredAt: new Date().toISOString() },
          { locale: target.locale },
        ),
      );
    const admins = await this.db.member.findMany({
      where: { role: "Admin", status: "ACTIVE", NOT: { id: actor.user.id } },
      select: { id: true, email: true, locale: true },
    });
    await this.notify([...admins], "mfa_reset_admin");
    if (randomHash) await this.auth.sendResetLink(target);
    return {
      reset: true,
      resetLinkSent: randomHash !== null && !!target.email,
    };
  }

  private async notify(
    admins: Pick<Member, "email" | "locale">[],
    kind: "security_policy" | "mfa_reset_admin",
  ): Promise<void> {
    await Promise.all(
      admins
        .filter((admin) => admin.email)
        .map((admin) =>
          this.queues.add(
            "auth.email",
            templateEmail("staff_alert", admin.email as string, {
              title: this.i18n.t(`emails.${kind}.subject`),
              paragraphs: [this.i18n.t(`emails.${kind}.body`)],
            }),
          ),
        ),
    );
  }
}
