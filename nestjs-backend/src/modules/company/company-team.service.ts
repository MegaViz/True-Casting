import { randomBytes } from "node:crypto";
import { templateEmail } from "../../shared/emails/job";
import { Injectable } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import { AuditWriter } from "../../core/audit/audit.writer";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { SessionService } from "../../core/session/session.service";
import {
  createOpaqueToken,
  hashToken,
} from "../../shared/utils/auth-token.util";
import { EntitlementsService } from "../billing/entitlements.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";

const INVITE_TTL = 7 * 24 * 60 * 60_000;
const openInvites = (now: Date) => ({
  acceptedAt: null,
  revokedAt: null,
  expiresAt: { gt: now },
});

@Injectable()
export class CompanyTeamService {
  constructor(
    private readonly db: PrismaService,
    private readonly entitlements: EntitlementsService,
    private readonly sessions: SessionService,
    private readonly audit: AuditWriter,
    private readonly outbox: OutboxWriter,
  ) {}

  private id(user: AuthUser) {
    if (!user.companyId) throw new DomainError("PROFILE_NOT_FOUND");
    return user.companyId;
  }

  private async lock(tx: Tx, companyId: string) {
    await tx.$queryRaw`SELECT id FROM company_profiles WHERE id = ${companyId}::uuid FOR UPDATE`;
  }

  private seatsUsed(tx: Tx, companyId: string) {
    return tx.companyMember.count({ where: { companyId, status: "ACTIVE" } });
  }

  async team(user: AuthUser) {
    const companyId = this.id(user);
    const [members, invites, plan] = await Promise.all([
      this.db.companyMember.findMany({
        where: { companyId, status: { not: "REMOVED" } },
        select: {
          memberId: true,
          role: true,
          status: true,
          member: {
            select: { firstName: true, lastName: true, lastSeenAt: true },
          },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      user.companyRole === "OWNER"
        ? this.db.companyInvite.findMany({
            where: { companyId, ...openInvites(new Date()) },
            select: { id: true, name: true, email: true, expiresAt: true },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          })
        : [],
      this.entitlements.read(companyId),
    ]);
    return {
      members: members.map(({ member, ...row }) => ({
        ...row,
        name: `${member.firstName} ${member.lastName}`.trim(),
        lastActiveAt: member.lastSeenAt,
      })),
      invites,
      seatsUsed: members.filter((row) => row.status === "ACTIVE").length,
      seatsAllowed: plan.seats,
    };
  }

  async invite(user: AuthUser, input: { email: string; name: string }) {
    const companyId = this.id(user);
    const token = createOpaqueToken();
    return runInTransaction(async (tx) => {
      await this.lock(tx, companyId);
      const now = new Date();
      const email = input.email.toLowerCase();
      const [plan, used, pending] = await Promise.all([
        this.entitlements.read(companyId, tx),
        this.seatsUsed(tx, companyId),
        tx.companyInvite.count({ where: { companyId, ...openInvites(now) } }),
      ]);
      if (used + pending >= plan.seats)
        throw new DomainError("SEAT_LIMIT_REACHED");
      const existing = await tx.companyInvite.findFirst({
        where: { companyId, email, ...openInvites(now) },
      });
      if (existing) throw new DomainError("ALREADY_INVITED");
      await tx.companyInvite.updateMany({
        where: {
          companyId,
          email,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { lte: now },
        },
        data: { revokedAt: now },
      });
      const invite = await tx.companyInvite.create({
        data: {
          companyId,
          email,
          name: input.name,
          invitedBy: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + INVITE_TTL),
        },
        select: {
          id: true,
          email: true,
          name: true,
          expiresAt: true,
          company: { select: { companyName: true } },
        },
      });
      const href = `${envConfig.FRONTEND_URL ?? project.url}/auth/company/accept?token=${encodeURIComponent(token)}`;
      await this.outbox.add(tx, {
        type: "company.team_invited",
        aggregateType: "company_invite",
        aggregateId: invite.id,
        payload: {
          ...templateEmail(
            "invitation",
            email,
            {
              variant: "team_invite",
              companyName: invite.company.companyName || undefined,
            },
            { locale: user.locale, secrets: { link: href } },
          ),
        },
      });
      await this.audit.write(
        tx,
        { user },
        {
          action: "company.team_invite",
          entityType: "company_invite",
          entityId: invite.id,
        },
      );
      return {
        id: invite.id,
        email: invite.email,
        name: invite.name,
        expiresAt: invite.expiresAt,
      };
    });
  }

  private async lookup(token: string, tx: Tx) {
    const row = await tx.companyInvite.findFirst({
      where: {
        tokenHash: hashToken(token),
        ...openInvites(new Date()),
        company: { member: { status: "ACTIVE" } },
      },
      include: { company: { select: { companyName: true, memberId: true } } },
    });
    if (!row) throw new DomainError("INVITE_INVALID");
    return row;
  }

  async preview(token: string) {
    const { company, name, expiresAt } = await this.lookup(token, this.db);
    return { companyName: company.companyName, name, expiresAt };
  }

  async accept(
    token: string,
    phone: string,
    recordConsents: (tx: Tx, memberId: string) => Promise<void>,
  ) {
    const { companyId } = await this.lookup(token, this.db);
    return runInTransaction(async (tx) => {
      await this.lock(tx, companyId);
      const invite = await this.lookup(token, tx);
      const now = new Date();
      const { seats } = await this.entitlements.read(companyId, tx);
      if ((await this.seatsUsed(tx, companyId)) >= seats)
        throw new DomainError("SEAT_LIMIT_REACHED");
      const username = `tc_${randomBytes(10).toString("hex")}`;
      const inserted = await tx.member.createMany({
        data: {
          username,
          firstName: invite.name,
          phoneE164: phone,
          phoneVerifiedAt: now,
          accountType: "COMPANY",
          onboardingStep: "DONE",
        },
        skipDuplicates: true,
      });
      if (inserted.count !== 1) throw new DomainError("ALREADY_REGISTERED");
      const member = await tx.member.findUniqueOrThrow({ where: { username } });
      await tx.companyMember.create({
        data: { companyId, memberId: member.id, role: "MEMBER" },
      });
      await tx.companyInvite.update({
        where: { id: invite.id },
        data: { acceptedAt: now },
      });
      await recordConsents(tx, member.id);
      await this.audit.write(
        tx,
        { user: member },
        {
          action: "company.team_join",
          entityType: "company_invite",
          entityId: invite.id,
        },
      );
      await this.outbox.add(tx, {
        type: "company.team_joined",
        aggregateType: "company",
        aggregateId: companyId,
        notify: [
          notify(
            invite.company.memberId,
            "company.member_joined",
            { name: member.firstName },
            DEEP_LINKS.companyTeam(),
          ),
        ],
      });
      return member;
    });
  }

  async revoke(user: AuthUser, inviteId: string) {
    const companyId = this.id(user);
    return runInTransaction(async (tx) => {
      await this.lock(tx, companyId);
      const now = new Date();
      const result = await tx.companyInvite.updateMany({
        where: { id: inviteId, companyId, ...openInvites(now) },
        data: { revokedAt: now },
      });
      if (result.count !== 1) throw new DomainError("NOT_FOUND");
      await this.audit.write(
        tx,
        { user },
        {
          action: "company.team_invite_revoked",
          entityType: "company_invite",
          entityId: inviteId,
        },
      );
      return { revoked: true };
    });
  }

  async activity(user: AuthUser) {
    const companyId = this.id(user);
    const [applications, listings, unlocks] = await Promise.all([
      this.db.applicationEvent.findMany({
        where: {
          application: {
            companyId,
            talent: {
              OR: [
                { isMinor: false },
                ...(user.companyVerified ? [{ isMinor: true }] : []),
              ],
            },
          },
        },
        select: {
          id: true,
          createdAt: true,
          actorMemberId: true,
          toStatus: true,
          application: {
            select: { id: true, listing: { select: { title: true } } },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
      }),
      this.db.listing.findMany({
        where: { companyId, submittedAt: { not: null } },
        select: {
          id: true,
          title: true,
          submittedAt: true,
          submittedByMemberId: true,
        },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        take: 20,
      }),
      this.db.chatThread.findMany({
        where: { companyId },
        select: {
          id: true,
          unlockedAt: true,
          companyMemberId: true,
          listingId: true,
        },
        orderBy: [{ unlockedAt: "desc" }, { id: "desc" }],
        take: 20,
      }),
    ]);
    const entries = [
      ...applications.map((row) => ({
        id: `application:${row.id}`,
        kind: "APPLICATION",
        at: row.createdAt,
        actorId: row.actorMemberId,
        title: row.application.listing.title,
        status: row.toStatus,
        targetId: row.application.id,
      })),
      ...listings.flatMap((row) =>
        row.submittedAt
          ? [
              {
                id: `listing:${row.id}`,
                kind: "LISTING",
                at: row.submittedAt,
                actorId: row.submittedByMemberId,
                title: row.title,
                status: null,
                targetId: row.id,
              },
            ]
          : [],
      ),
      ...unlocks.map((row) => ({
        id: `unlock:${row.id}`,
        kind: "UNLOCK",
        at: row.unlockedAt,
        actorId: row.companyMemberId,
        title: null,
        status: null,
        targetId: row.id,
      })),
    ]
      .sort(
        (a, b) => b.at.getTime() - a.at.getTime() || b.id.localeCompare(a.id),
      )
      .slice(0, 20);
    const actorIds = [
      ...new Set(entries.flatMap(({ actorId }) => (actorId ? [actorId] : []))),
    ];
    const actors = await this.db.member.findMany({
      where: { id: { in: actorIds }, role: "member" },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        companyMembership: { select: { companyId: true } },
      },
    });
    const names = new Map(
      actors
        .filter((actor) => actor.companyMembership?.companyId === companyId)
        .map((actor) => [
          actor.id,
          `${actor.firstName} ${actor.lastName}`.trim(),
        ]),
    );
    return entries.map(({ actorId, ...row }) => ({
      ...row,
      actorName: actorId ? (names.get(actorId) ?? null) : null,
    }));
  }

  async remove(user: AuthUser, memberId: string) {
    const companyId = this.id(user);
    await runInTransaction(async (tx) => {
      await this.lock(tx, companyId);
      const result = await tx.companyMember.updateMany({
        where: {
          companyId,
          memberId,
          role: "MEMBER",
          status: { not: "REMOVED" },
        },
        data: { status: "REMOVED" },
      });
      if (result.count !== 1) throw new DomainError("NOT_FOUND");
      await tx.member.update({
        where: { id: memberId },
        data: { sessionVersion: { increment: 1 } },
      });
      await tx.refreshToken.updateMany({
        where: { memberId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.write(
        tx,
        { user },
        {
          action: "company.team_removed",
          entityType: "member",
          entityId: memberId,
        },
      );
    });
    await this.sessions.revokeMember(memberId);
    await this.entitlements.invalidate(companyId);
    return { removed: true };
  }
}
