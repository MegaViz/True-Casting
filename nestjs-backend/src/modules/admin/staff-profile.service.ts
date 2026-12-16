/** A staff member's own contact phone and sign-in email. */
import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import type { AuthEventContext } from "../auth/events/auth-events.service";
import { EmailChangeService } from "../auth/email-change/email-change.service";

type Actor = AuditActor & { user: AuthUser };

@Injectable()
export class StaffProfileService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditWriter,
    private readonly emailChange: EmailChangeService,
  ) {}

  async get(user: AuthUser) {
    const member = await this.db.member.findUniqueOrThrow({
      where: { id: user.id },
      select: { email: true, staffPhone: true },
    });
    return { email: member.email, phone: member.staffPhone };
  }

  async setPhone(actor: Actor, phone: string | null) {
    await runInTransaction(async (tx) => {
      await tx.member.update({
        where: { id: actor.user.id },
        data: { staffPhone: phone },
      });
      await this.audit.write(tx, actor, {
        action: "staff.phone_change",
        entityType: "member",
        entityId: actor.user.id,
        after: { phoneSet: phone !== null },
      });
    });
    return this.get(actor.user);
  }

  /** The route is behind `@RequireReauth()`; the code goes to the new address. */
  startEmailChange(user: AuthUser, newEmail: string, ctx: AuthEventContext) {
    return this.emailChange.start(user, newEmail, ctx);
  }

  async confirmEmailChange(actor: Actor, code: string, ctx: AuthEventContext) {
    await this.emailChange.confirm(actor.user, code, ctx, actor);
    return this.get(actor.user);
  }
}
