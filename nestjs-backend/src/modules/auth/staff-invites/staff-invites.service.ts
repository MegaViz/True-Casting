/**
 * Staff accounts are created only by invitation (or the seed script): an
 * Admin invites an email, the link (72 h, single use, hashed at rest) lets the
 * invitee set a password; MFA enrolment is then enforced by AccessGuard.
 */
import { templateEmail } from "../../../shared/emails/job";
import { Injectable } from "@nestjs/common";
import type { Member, MemberRole } from "@prisma/client";
import type { AuthUser } from "../../../common/auth/auth-user";
import { envConfig } from "../../../config/env.validation";
import { project } from "../../../config/project";
import { AuditWriter } from "../../../core/audit/audit.writer";
import { DomainError } from "../../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../../core/prisma/prisma.service";
import { QueueService } from "../../../core/queue/queue.service";
import {
  createOpaqueToken,
  hashToken,
} from "../../../shared/utils/auth-token.util";
import { hashPassword } from "../../../shared/utils/password.util";
import { uniqueUsername } from "../auth.service";

const INVITE_TTL_MS = 72 * 3600 * 1000;
export const STAFF_ROLES: MemberRole[] = ["Admin", "Support"];

@Injectable()
export class StaffInvitesService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditWriter,
    private readonly queues: QueueService,
  ) {}

  async invite(
    actor: AuthUser,
    input: { email: string; role: MemberRole; staffRoleId?: string | null },
    meta: { ip?: string; userAgent?: string },
  ) {
    if (input.role === "Admin" && actor.role !== "Admin")
      throw new DomainError("FORBIDDEN");
    if (!STAFF_ROLES.includes(input.role))
      throw new DomainError("VALIDATION_ERROR", { role: "Admin or Support" });
    const email = input.email.trim().toLowerCase();
    const existing = await this.db.member.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing)
      throw new DomainError("DUPLICATE_KEY", {
        email: "An account with this email already exists",
      });

    const rawToken = createOpaqueToken();
    const invite = await runInTransaction(async (tx) => {
      await tx.adminInvite.updateMany({
        where: { email, acceptedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      const created = await tx.adminInvite.create({
        data: {
          email,
          role: input.role,
          staffRoleId: input.staffRoleId ?? null,
          tokenHash: hashToken(rawToken),
          invitedBy: actor.id,
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        },
      });
      await this.audit.write(
        tx,
        { user: actor, ...meta },
        {
          action: "staff.invite",
          entityType: "admin_invite",
          entityId: created.id,
          after: { email, role: input.role },
        },
      );
      return created;
    });

    // The accept page lives on the web app (`/auth/staff/accept`), served on the admin host.
    const origin = (
      envConfig.ADMIN_URL ??
      envConfig.FRONTEND_URL ??
      project.url
    ).replace(/\/$/, "");
    const link = `${origin}/auth/staff/accept?token=${encodeURIComponent(rawToken)}`;
    // The link carries a raw token: encrypted in the queue, like codes (S13).
    await this.queues.add(
      "email.send",
      templateEmail(
        "invitation",
        email,
        { variant: "staff_invite", role: input.role },
        { secrets: { link } },
      ),
    );
    return {
      id: invite.id,
      email,
      role: invite.role,
      expiresAt: invite.expiresAt,
    };
  }

  async accept(input: {
    token: string;
    password: string;
    firstName: string;
    lastName: string;
    username?: string;
  }): Promise<Member> {
    const passwordHash = await hashPassword(input.password);
    const record = await this.db.adminInvite.findUnique({
      where: { tokenHash: hashToken(input.token) },
    });
    if (
      !record ||
      record.acceptedAt ||
      record.revokedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new DomainError("INVITE_INVALID");
    }
    const username = await uniqueUsername(
      this.db,
      input.username,
      record.email.split("@")[0] ?? "staff",
    );
    return runInTransaction(
      async (tx) => {
        const claimed = await tx.adminInvite.updateMany({
          where: { id: record.id, acceptedAt: null, revokedAt: null },
          data: { acceptedAt: new Date() },
        });
        if (claimed.count !== 1) throw new DomainError("INVITE_INVALID");
        if (
          await tx.member.findUnique({
            where: { email: record.email },
            select: { id: true },
          })
        ) {
          throw new DomainError("INVITE_INVALID");
        }
        const member = await tx.member.create({
          data: {
            email: record.email,
            emailVerifiedAt: new Date(),
            username,
            firstName: input.firstName,
            lastName: input.lastName,
            passwordHash,
            passwordChangedAt: new Date(),
            role: record.role,
            staffRoleId: record.staffRoleId,
            accountType: null,
            onboardingStep: "DONE",
          },
        });
        await this.audit.write(
          tx,
          { user: { id: member.id, role: member.role } },
          {
            action: "staff.invite_accepted",
            entityType: "member",
            entityId: member.id,
            after: { role: member.role },
          },
        );
        return member;
      },
      { isolation: "Serializable" },
    );
  }
}
