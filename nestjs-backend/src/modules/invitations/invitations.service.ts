/** Invitations to a post (the only writer of `invitations`). */
import { Injectable } from "@nestjs/common";
import type { Invitation, Prisma } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { maskOptional } from "../../core/text/contact-masker";
import { BlocksService } from "../blocks/blocks.service";
import { ChatService } from "../chat/chat.service";
import { CompanyService } from "../company/company.service";
import { ListingsService } from "../listings/listings.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";

const EXPIRES_DAYS = 14;

interface PageQuery {
  cursor?: string;
  limit: number;
}

const baseDto = (row: Invitation) => ({
  id: row.id,
  listingId: row.listingId,
  talentId: row.talentId,
  message: row.message,
  status: row.status,
  threadId: row.threadId,
  expiresAt: row.expiresAt,
  respondedAt: row.respondedAt,
  createdAt: row.createdAt,
});

const olderThan = (cursor?: string): Prisma.InvitationWhereInput => {
  const after = decodeCursor<{ at: string; id: string }>(cursor);
  if (!after) return {};
  const at = new Date(after.at);
  return {
    OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: after.id } }],
  };
};

const cursorOf = (row: Invitation) => ({
  at: row.createdAt.toISOString(),
  id: row.id,
});

@Injectable()
export class InvitationsService {
  constructor(
    private readonly db: PrismaService,
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly blocks: BlocksService,
    private readonly chat: ChatService,
    private readonly outbox: OutboxWriter,
  ) {}

  private async assertInvitable(
    user: AuthUser,
    listingId: string,
    talentId: string,
  ) {
    if (!user.companyVerified) throw new DomainError("COMPANY_NOT_VERIFIED");
    const listing = await this.listings.loadOwned(user, listingId);
    if (listing.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
    await this.talent.viewAsCompany(user, talentId);
    const profile = await this.talent.byId(talentId);
    if (!profile) throw new DomainError("TALENT_NOT_FOUND");
    const adultsWelcome =
      listing.roles.length === 0 || listing.roles.some((r) => !r.isChildRole);
    if (profile.isMinor ? !listing.hasChildRoles : !adultsWelcome)
      throw new DomainError("ROLE_NOT_ELIGIBLE");
    const [application, thread] = await Promise.all([
      this.db.application.findFirst({
        where: { listingId, talentId },
        select: { id: true },
      }),
      this.db.chatThread.findFirst({
        where: { listingId, talentId },
        select: { id: true },
      }),
    ]);
    if (application) throw new DomainError("ALREADY_APPLIED");
    if (thread) throw new DomainError("ALREADY_INVITED");
    return { listing, profile };
  }

  async send(
    user: AuthUser,
    input: { listingId: string; talentId: string; message?: string },
  ) {
    const { listing, profile } = await this.assertInvitable(
      user,
      input.listingId,
      input.talentId,
    );
    const companyId = user.companyId as string;
    const company = await this.company.byId(companyId);
    const invitation = await runInTransaction(async (tx) => {
      const created = await tx.invitation.create({
        data: {
          listingId: listing.id,
          companyId,
          talentId: profile.id,
          invitedBy: user.id,
          message: maskOptional(input.message) ?? null,
          expiresAt: new Date(Date.now() + EXPIRES_DAYS * 86_400_000),
        },
      });
      await this.outbox.add(tx, {
        type: "invitation.sent",
        aggregateType: "invitation",
        aggregateId: created.id,
        notify: [
          notify(
            profile.memberId,
            "invitation.received",
            {
              companyName: company?.companyName ?? "",
              listingTitle: listing.title,
            },
            DEEP_LINKS.invitations(),
          ),
        ],
      });
      return created;
    });
    return baseDto(invitation);
  }

  async sent(user: AuthUser, query: PageQuery & { listingId?: string }) {
    const rows = await this.db.invitation.findMany({
      where: {
        companyId: user.companyId as string,
        ...(query.listingId ? { listingId: query.listingId } : {}),
        ...olderThan(query.cursor),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });
    const names = await this.talent.namesByIds(rows.map((r) => r.talentId));
    return toPage(
      rows,
      query.limit,
      (row) => ({ ...baseDto(row), talentName: names.get(row.talentId) ?? "" }),
      cursorOf,
    );
  }

  async mine(user: AuthUser, query: PageQuery) {
    const rows = await this.db.invitation.findMany({
      where: { talentId: user.talentId as string, ...olderThan(query.cursor) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
    });
    const cards = await this.listings.cachedDtos(rows.map((r) => r.listingId));
    return toPage(
      rows,
      query.limit,
      (row) => {
        const card = cards.get(row.listingId);
        return {
          ...baseDto(row),
          listing: card
            ? {
                id: card.id,
                title: card.title,
                type: card.type,
                status: card.status,
                applyBy: card.applyBy,
                company: card.company,
              }
            : null,
        };
      },
      cursorOf,
    );
  }

  /** The invitation of this talent; blocks either way make it look missing. */
  private async forTalent(user: AuthUser, id: string) {
    const invitation = await this.db.invitation.findUnique({
      where: { id },
      include: {
        company: { select: { memberId: true, companyName: true } },
        listing: { select: { title: true } },
      },
    });
    if (
      !invitation ||
      invitation.talentId !== user.talentId ||
      (await this.blocks.blockedPeersOfCompany(invitation.companyId)).includes(
        user.id,
      )
    )
      throw new DomainError("INVITATION_NOT_FOUND");
    return invitation;
  }

  async accept(user: AuthUser, id: string) {
    const invitation = await this.forTalent(user, id);
    const talentName = await this.talentName(user);
    const updated = await runInTransaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: { id, status: "PENDING", expiresAt: { gt: new Date() } },
        data: { status: "ACCEPTED", respondedAt: new Date() },
      });
      if (claimed.count !== 1) throw new DomainError("INVITATION_CLOSED");
      const listing = await tx.listing.findUnique({
        where: { id: invitation.listingId },
        select: { status: true },
      });
      if (listing?.status !== "LIVE") throw new DomainError("LISTING_NOT_LIVE");
      const threadId = await this.chat.openFromInvitation(
        tx,
        invitation,
        user.id,
      );
      await this.outbox.add(tx, {
        type: "invitation.answered",
        aggregateType: "invitation",
        aggregateId: id,
        payload: { status: "ACCEPTED" },
        notify: [
          notify(
            invitation.company.memberId,
            "invitation.accepted",
            { talentName, listingTitle: invitation.listing.title },
            threadId
              ? DEEP_LINKS.thread(threadId)
              : DEEP_LINKS.listing(invitation.listingId),
          ),
        ],
      });
      return tx.invitation.update({ where: { id }, data: { threadId } });
    });
    return baseDto(updated);
  }

  async decline(user: AuthUser, id: string) {
    const invitation = await this.forTalent(user, id);
    const talentName = await this.talentName(user);
    const updated = await runInTransaction(async (tx) => {
      const claimed = await tx.invitation.updateMany({
        where: { id, status: "PENDING", expiresAt: { gt: new Date() } },
        data: { status: "DECLINED", respondedAt: new Date() },
      });
      if (claimed.count !== 1) throw new DomainError("INVITATION_CLOSED");
      await this.outbox.add(tx, {
        type: "invitation.answered",
        aggregateType: "invitation",
        aggregateId: id,
        payload: { status: "DECLINED" },
        notify: [
          notify(
            invitation.company.memberId,
            "invitation.declined",
            { talentName, listingTitle: invitation.listing.title },
            DEEP_LINKS.listing(invitation.listingId),
          ),
        ],
      });
      return tx.invitation.findUniqueOrThrow({ where: { id } });
    });
    return baseDto(updated);
  }

  async cancel(user: AuthUser, id: string) {
    const owned = await this.db.invitation.findUnique({ where: { id } });
    if (!owned || owned.companyId !== user.companyId)
      throw new DomainError("INVITATION_NOT_FOUND");
    const updated = await this.db.invitation.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "CANCELLED", respondedAt: new Date() },
    });
    if (updated.count !== 1) throw new DomainError("INVITATION_CLOSED");
    return baseDto(
      await this.db.invitation.findUniqueOrThrow({ where: { id } }),
    );
  }

  private async talentName(user: AuthUser): Promise<string> {
    const talentId = user.talentId as string;
    return (await this.talent.namesByIds([talentId])).get(talentId) ?? "";
  }

  /** Hourly `invitations.expire`. */
  async expireDue(): Promise<number> {
    const result = await this.db.invitation.updateMany({
      where: { status: "PENDING", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED" },
    });
    return result.count;
  }
}
