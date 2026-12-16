/**
 * Adding or changing the account email: a code goes to the *new* address, bound
 * to the session and to `authVersion`. Shared by members (needed for EMAIL 2FA:
 * phone accounts have no email) and staff (`/admin/me/email*`). Callers are
 * behind `@RequireReauth()`, so no password or TOTP field is asked for here.
 *
 * A taken address gets the same answer and no code. A unique-violation at
 * confirm returns the generic invalid-code error.
 */
import { templateEmail } from "../../../shared/emails/job";
import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthUser } from "../../../common/auth/auth-user";
import { type AuditActor, AuditWriter } from "../../../core/audit/audit.writer";
import {
  decryptField,
  encryptField,
} from "../../../core/crypto/field-encryption";
import { DomainError } from "../../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../../core/prisma/prisma.service";
import { QueueService } from "../../../core/queue/queue.service";
import { RedisService } from "../../../core/redis/redis.service";
import { SessionService } from "../../../core/session/session.service";
import {
  type AuthEventContext,
  AuthEventsService,
} from "../events/auth-events.service";
import { EmailCodeService } from "../mfa/email-code.service";
import { markReauthed } from "../reauth/reauth.keys";

const CODE_TTL_SECONDS = 15 * 60;

@Injectable()
export class EmailChangeService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly emailCodes: EmailCodeService,
    private readonly events: AuthEventsService,
    private readonly sessions: SessionService,
    private readonly queues: QueueService,
    private readonly audit: AuditWriter,
  ) {}

  private key(memberId: string) {
    return this.redis.key("emailchange", memberId);
  }

  async start(user: AuthUser, newEmail: string, ctx: AuthEventContext) {
    const member = await this.db.member.findUniqueOrThrow({
      where: { id: user.id },
    });
    const taken = await this.db.member.findUnique({
      where: { email: newEmail },
      select: { id: true },
    });
    // A taken address (even the member's own) gets the same answer, without a code.
    if (!taken) {
      await this.emailCodes.issue({
        key: this.key(user.id),
        locale: member.locale,
        ttlSeconds: CODE_TTL_SECONDS,
        limited: false,
        binding: {
          purpose: "email",
          subject: newEmail,
          memberId: user.id,
          email: newEmail,
          authVersion: member.authVersion,
        },
        extra: {
          e: encryptField(newEmail),
          av: String(member.authVersion),
          sid: user.sid,
        },
      });
      await this.events.log("email.change_requested", { member, ctx });
    }
    return { expiresIn: CODE_TTL_SECONDS };
  }

  async confirm(
    user: AuthUser,
    code: string,
    ctx: AuthEventContext,
    actor?: AuditActor,
  ) {
    const invalid = () => new DomainError("WORK_EMAIL_CODE_INVALID");
    const key = this.key(user.id);
    const stored = await this.emailCodes.reserve(key);
    if (!stored?.e || stored.sid !== user.sid) throw invalid();
    const newEmail = decryptField(stored.e);
    const member = await this.db.member.findUniqueOrThrow({
      where: { id: user.id },
    });
    if (
      Number(stored.av) !== member.authVersion ||
      !this.emailCodes.matches(
        stored,
        {
          purpose: "email",
          subject: newEmail,
          memberId: user.id,
          email: newEmail,
          authVersion: member.authVersion,
        },
        code,
      )
    )
      throw invalid();
    // Only the request that deletes the code may change the address.
    if (!(await this.emailCodes.consume(key))) throw invalid();

    const result = await runInTransaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${user.id}::uuid FOR UPDATE`;
      const locked = await tx.member.findUniqueOrThrow({
        where: { id: user.id },
      });
      if (locked.authVersion !== member.authVersion) throw invalid();
      let updated: { authVersion: number; sessionVersion: number };
      try {
        updated = await tx.member.update({
          where: { id: user.id },
          data: {
            email: newEmail,
            emailVerifiedAt: new Date(),
            authVersion: { increment: 1 },
          },
          select: { authVersion: true, sessionVersion: true },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        )
          throw invalid();
        throw error;
      }
      await tx.refreshToken.updateMany({
        where: {
          memberId: user.id,
          revokedAt: null,
          NOT: { family: user.sid },
        },
        data: { revokedAt: new Date() },
      });
      // A reset link sent to the old address must not outlive the change (S10).
      await tx.passwordResetToken.deleteMany({
        where: { memberId: user.id, usedAt: null },
      });
      await this.events.record(tx, "email.changed", { member, ctx });
      if (actor)
        await this.audit.write(tx, actor, {
          action: "staff.email_change",
          entityType: "member",
          entityId: user.id,
          before: { email: locked.email },
          after: { email: newEmail },
        });
      return { ...updated, oldEmail: locked.email };
    });
    await this.sessions.revokeOthers(user.id, user.sid);
    await this.sessions.refreshMember(user.id);
    await markReauthed(
      this.redis,
      user.sid,
      result.sessionVersion,
      result.authVersion,
    );
    if (result.oldEmail) {
      const base =
        member.role === "member" ? "email_changed" : "staff_email_changed";
      await this.queues.add(
        "auth.email",
        templateEmail(
          "security_alert",
          result.oldEmail,
          { variant: base, occurredAt: new Date().toISOString() },
          { locale: member.locale },
        ),
      );
    }
    return { email: newEmail };
  }
}
