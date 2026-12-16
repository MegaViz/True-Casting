/**
 * Chat: unlock (1 credit, idempotent, race-safe), the shared send path for
 * sockets and REST, read state, agreed terms, post links, the 72-hour
 * no-reply refund and contact reveal on selection. The only module that
 * writes chat_* tables and agreed_terms.
 */
import { Injectable } from "@nestjs/common";
import type {
  ChatMessage,
  ChatReadState,
  ChatThread,
  Prisma,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { decodeCursor, toPage } from "../../common/pagination/cursor";
import { decryptField, encryptField } from "../../core/crypto/field-encryption";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import { metrics } from "../../core/observability/metrics";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { RateLimiterService } from "../../core/rate-limit/rate-limiter.service";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import {
  companyRoom,
  RealtimeService,
  threadRoom,
} from "../../core/realtime/realtime.service";
import { maskContacts } from "../../core/text/contact-masker";
import { isSocialPostUrl } from "../../core/text/social-links";
import { ApplicationsService } from "../applications/applications.service";
import { BlocksService } from "../blocks/blocks.service";
import { PricingService } from "../catalog/pricing.service";
import {
  activeCompanyMembership,
  CompanyDirectoryService,
} from "../company/company-directory.service";
import { CompanyService } from "../company/company.service";
import { CreditsService } from "../credits/credits.service";
import { unlockPrice } from "../credits/unlock-price";
import { ListingsService } from "../listings/listings.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";
import type {
  AgreedTermsDto,
  MessagesQuery,
  AnySendDto,
  SendDto,
  UnlockDto,
} from "./dto/chat.dto";

export const messageDto = (message: ChatMessage) => ({
  id: message.id.toString(),
  threadId: message.threadId,
  senderMemberId: message.senderMemberId,
  kind: message.kind,
  text: message.moderation === "REMOVED" ? "" : message.bodyMasked,
  masked: message.maskHits > 0,
  removed: message.moderation === "REMOVED",
  /** End-to-end encrypted: `text` is empty and clients decrypt `ciphertext` (base64). */
  encrypted: message.ciphertext !== null,
  ...(message.ciphertext !== null && message.moderation !== "REMOVED"
    ? {
        ciphertext: Buffer.from(message.ciphertext).toString("base64"),
        epoch: message.epoch?.toString() ?? null,
        senderDeviceId: message.senderDeviceId,
      }
    : {}),
  meta: message.meta,
  clientMsgId: message.clientMsgId,
  createdAt: message.createdAt,
});

@Injectable()
export class ChatService {
  constructor(
    private readonly db: PrismaService,
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly company: CompanyService,
    private readonly directory: CompanyDirectoryService,
    private readonly credits: CreditsService,
    private readonly pricing: PricingService,
    private readonly applications: ApplicationsService,
    private readonly blocks: BlocksService,
    private readonly outbox: OutboxWriter,
    private readonly realtime: RealtimeService,
    private readonly limiter: RateLimiterService,
    private readonly flags: FeatureFlagsService,
  ) {}

  // ------------------------------------------------------------------ unlock

  /**
   * Returns the existing thread free of charge, otherwise debits the unlock
   * cost and opens the thread with a refund deadline. The wallet row lock
   * serialises concurrent unlocks of one company, so a balance of N opens at
   * most N threads and never goes negative.
   */
  async unlock(user: AuthUser, input: UnlockDto) {
    if (!user.companyVerified) throw new DomainError("COMPANY_NOT_VERIFIED");
    const companyId = user.companyId as string;
    const listing = await this.listings.loadOwned(user, input.listingId);
    // A published post that is being edited still has its applicants.
    const editing =
      listing.publishedAt !== null &&
      ["DRAFT", "UNDER_REVIEW", "REJECTED"].includes(listing.status);
    if (listing.status !== "LIVE" && listing.status !== "CLOSED" && !editing)
      throw new DomainError("LISTING_NOT_LIVE");
    await this.talent.viewAsCompany(user, input.talentId);
    const talentMemberId = await this.talent.memberIdFor(input.talentId);
    if (!talentMemberId) throw new DomainError("TALENT_NOT_FOUND");
    const { settings, application, price } = await this.priceFor(
      listing.id,
      input.talentId,
    );

    const { thread, charged } = await runInTransaction(async (tx) => {
      await this.credits.lockWallet(tx, companyId);
      const existing = await tx.chatThread.findUnique({
        where: {
          companyId_talentId_listingId: {
            companyId,
            talentId: input.talentId,
            listingId: listing.id,
          },
        },
      });
      if (existing) return { thread: existing, charged: false };
      if (input.expectedCost !== undefined && input.expectedCost !== price.cost)
        throw new DomainError("UNLOCK_PRICE_CHANGED", { cost: price.cost });

      const now = new Date();
      const refundDueAt = new Date(
        now.getTime() + settings.refundWindowHours * 3_600_000,
      );
      const created = await tx.chatThread.create({
        data: {
          listingId: listing.id,
          applicationId: application?.id ?? null,
          companyId,
          talentId: input.talentId,
          companyMemberId: user.id,
          talentMemberId,
          unlockedAt: now,
          refundDueAt,
          contactsRevealedAt: application?.status === "SELECTED" ? now : null,
        },
      });
      const debit = await this.credits.move(tx, {
        companyId,
        delta: -price.cost,
        reason: "UNLOCK",
        refType: "THREAD",
        refId: created.id,
        actorMemberId: user.id,
      });
      await tx.chatThread.update({
        where: { id: created.id },
        data: { unlockLedgerId: debit.ledgerId },
      });
      await tx.chatReadState.createMany({
        data: [
          ...(await this.directory.activeMemberIds(companyId, tx)),
          talentMemberId,
        ].map((memberId) => ({ threadId: created.id, memberId })),
        skipDuplicates: true,
      });
      const companyName =
        (await this.company.byId(companyId, tx))?.companyName ?? "";
      await this.outbox.add(tx, {
        type: "chat.unlocked",
        aggregateType: "thread",
        aggregateId: created.id,
        payload: {
          threadId: created.id,
          refundDueAt: refundDueAt.toISOString(),
        },
        notify: [
          notify(
            talentMemberId,
            "chat.unlocked",
            { companyName, listingTitle: listing.title },
            DEEP_LINKS.thread(created.id),
          ),
        ],
      });
      return { thread: created, charged: true };
    });
    if (charged) {
      this.realtime.emitToRoom(companyRoom(companyId), "company.activity", {
        kind: "UNLOCK",
        targetId: thread.id,
      });
    }
    return { thread: await this.threadDto(user, thread), charged };
  }

  /** What a conversation with this talent about this post costs right now. */
  private async priceFor(listingId: string, talentId: string) {
    const [settings, application, invitation, talent] = await Promise.all([
      this.pricing.settings(),
      this.applications.findForPair(listingId, talentId),
      this.db.invitation.findUnique({
        where: { listingId_talentId: { listingId, talentId } },
        select: { status: true },
      }),
      this.talent.byId(talentId),
    ]);
    const price = unlockPrice(
      {
        hasApplication:
          application !== null && application.status !== "WITHDRAWN",
        hasAcceptedInvitation: invitation?.status === "ACCEPTED",
        followersTotal: Number(talent?.followersTotal ?? 0),
      },
      settings,
    );
    return { settings, application, price };
  }

  /** Cost before unlocking; an existing conversation is free to open. */
  async unlockQuote(
    user: AuthUser,
    input: { listingId: string; talentId: string },
  ) {
    const companyId = user.companyId as string;
    const listing = await this.listings.loadOwned(user, input.listingId);
    await this.talent.viewAsCompany(user, input.talentId);
    const [{ price }, wallet, thread] = await Promise.all([
      this.priceFor(listing.id, input.talentId),
      this.credits.wallet(companyId),
      this.db.chatThread.findUnique({
        where: {
          companyId_talentId_listingId: {
            companyId,
            talentId: input.talentId,
            listingId: listing.id,
          },
        },
        select: { id: true },
      }),
    ]);
    return { ...price, balance: wallet.balance, threadId: thread?.id ?? null };
  }

  /**
   * Opens the conversation of an accepted invitation inside the caller's
   * transaction. Charges the applicant price when the wallet covers it;
   * returns null (nothing opened) when it does not.
   */
  async openFromInvitation(
    tx: Tx,
    invitation: {
      listingId: string;
      companyId: string;
      talentId: string;
      invitedBy: string;
    },
    talentMemberId: string,
  ): Promise<string | null> {
    const { listingId, companyId, talentId, invitedBy } = invitation;
    const settings = await this.pricing.settings();
    const balance = await this.credits.lockWallet(tx, companyId);
    const existing = await tx.chatThread.findUnique({
      where: {
        companyId_talentId_listingId: { companyId, talentId, listingId },
      },
      select: { id: true },
    });
    if (existing) return existing.id;
    if (balance < settings.unlockCost) return null;
    const now = new Date();
    const thread = await tx.chatThread.create({
      data: {
        listingId,
        companyId,
        talentId,
        companyMemberId: invitedBy,
        talentMemberId,
        unlockedAt: now,
        refundDueAt: now,
        // The talent has answered, so the no-reply refund never applies.
        refundStatus: "NOT_DUE",
      },
    });
    if (settings.unlockCost > 0) {
      const debit = await this.credits.move(tx, {
        companyId,
        delta: -settings.unlockCost,
        reason: "UNLOCK",
        refType: "THREAD",
        refId: thread.id,
        actorMemberId: invitedBy,
      });
      await tx.chatThread.update({
        where: { id: thread.id },
        data: { unlockLedgerId: debit.ledgerId },
      });
    }
    await tx.chatReadState.createMany({
      data: [
        ...(await this.directory.activeMemberIds(companyId, tx)),
        talentMemberId,
      ].map((memberId) => ({
        threadId: thread.id,
        memberId,
      })),
      skipDuplicates: true,
    });
    return thread.id;
  }

  // ------------------------------------------------------------------ threads

  /** The member's active E2EE device row id for a client device id. */
  private async e2eeDeviceOf(
    memberId: string,
    deviceId: string | undefined,
  ): Promise<string | null> {
    if (!deviceId) return null;
    const device = await this.db.e2eeDevice.findUnique({
      where: { memberId_deviceId: { memberId, deviceId } },
      select: { id: true, revokedAt: true },
    });
    return device && !device.revokedAt ? device.id : null;
  }

  async participantThread(
    user: Pick<AuthUser, "id" | "companyId" | "companySeatLocked">,
    threadId: string,
    client: Tx | PrismaService = this.db,
  ): Promise<ChatThread> {
    if (user.companySeatLocked) throw new DomainError("COMPANY_SEAT_LOCKED");
    const thread = await client.chatThread.findUnique({
      where: { id: threadId },
    });
    if (
      !thread ||
      (thread.companyId !== user.companyId && thread.talentMemberId !== user.id)
    ) {
      throw new DomainError("THREAD_NOT_FOUND");
    }
    return thread;
  }

  private async unreadFor(threadId: string, memberId: string): Promise<number> {
    const state = await this.db.chatReadState.findUnique({
      where: { threadId_memberId: { threadId, memberId } },
      select: { unreadCount: true },
    });
    return state?.unreadCount ?? 0;
  }

  /**
   * Builds the thread rows for a page with five batched reads (listings,
   * company summaries, talent names, unread counters) instead of per-thread
   * lookups; `threadDto` is the single-thread case.
   */
  async threadDtos(
    user: Pick<AuthUser, "id" | "companyId">,
    threads: ChatThread[],
  ) {
    if (threads.length === 0) return [];
    const [listings, companies, names, states, receipts, photos] =
      await Promise.all([
        this.listings.briefsByIds(threads.map((t) => t.listingId)),
        this.company.summaries(threads.map((t) => t.companyId)),
        this.talent.namesByIds(threads.map((t) => t.talentId)),
        this.db.chatReadState.findMany({
          where: {
            memberId: user.id,
            threadId: { in: threads.map((t) => t.id) },
          },
          select: { threadId: true, unreadCount: true },
        }),
        this.peerReceipts(user, threads),
        this.talent.photosByIds(threads.map((t) => t.talentId)),
      ]);
    const unread = new Map(states.map((s) => [s.threadId, s.unreadCount]));
    return threads.map((thread) => {
      const isCompany = thread.companyId === user.companyId;
      return {
        id: thread.id,
        listing: listings.get(thread.listingId) ?? null,
        company: companies.get(thread.companyId) ?? null,
        talent: {
          id: thread.talentId,
          displayName: names.get(thread.talentId) ?? "",
          ...(isCompany ? { photo: photos.get(thread.talentId) ?? null } : {}),
        },
        role: isCompany ? "COMPANY" : "TALENT",
        status: thread.status,
        canSend:
          thread.status === "OPEN" &&
          (isCompany || thread.firstCompanyMsgAt !== null),
        contactsRevealed: thread.contactsRevealedAt !== null,
        /** NONE or MLS; messages before `encryptedSince` were not end-to-end encrypted. */
        encryption: thread.encryption,
        e2eeEpoch: thread.e2eeEpoch.toString(),
        encryptedSince: thread.e2eeEnabledAt,
        unlockedAt: thread.unlockedAt,
        ...(isCompany
          ? {
              refund: {
                status: thread.refundStatus,
                dueAt: thread.refundDueAt,
              },
            }
          : {}),
        lastMessageAt: thread.lastMessageAt,
        lastMessagePreview: thread.lastMessagePreview,
        unread: unread.get(thread.id) ?? 0,
        /** The other side's receipt pointers (null when receipts are off). */
        peerReceipt: receipts.get(thread.id) ?? null,
      };
    });
  }

  async threadDto(
    user: Pick<AuthUser, "id" | "companyId">,
    thread: ChatThread,
  ) {
    const [dto] = await this.threadDtos(user, [thread]);
    return dto as NonNullable<typeof dto>;
  }

  async threads(user: AuthUser, cursor: string | undefined, limit: number) {
    if (user.companySeatLocked) throw new DomainError("COMPANY_SEAT_LOCKED");
    if (user.accountType === "COMPANY" && !user.companyId)
      return { items: [], nextCursor: null };
    const after = decodeCursor<{ at: string; id: string }>(cursor);
    const mine: Prisma.ChatThreadWhereInput =
      user.accountType === "COMPANY"
        ? { companyId: user.companyId as string }
        : { talentMemberId: user.id };
    const rows = await this.db.chatThread.findMany({
      where: {
        ...mine,
        ...(after
          ? {
              OR: [
                { updatedAt: { lt: new Date(after.at) } },
                { updatedAt: new Date(after.at), id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    const page = toPage(
      rows,
      limit,
      (row) => row,
      (row) => ({ at: row.updatedAt.toISOString(), id: row.id }),
    );
    return {
      items: await this.threadDtos(user, page.items),
      nextCursor: page.nextCursor,
    };
  }

  /** Shortlisted applicants without a conversation ("Unlock (1 credit)" rows). */
  async leads(user: AuthUser) {
    const companyId = user.companyId as string;
    const blocked = await this.blocks.blockedPeersOfCompany(companyId);
    const [settings, rows] = await Promise.all([
      this.pricing.settings(),
      this.db.application.findMany({
        where: {
          companyId,
          status: "SHORTLISTED",
          talent: {
            memberId: { notIn: blocked },
            visibility: "VISIBLE",
            ...(user.companyVerified ? {} : { isMinor: false }),
          },
        },
        orderBy: { shortlistedAt: "desc" },
        take: 100,
        select: {
          id: true,
          talentId: true,
          listingId: true,
          listing: { select: { title: true, type: true } },
        },
      }),
    ]);
    const talentIds = rows.map((row) => row.talentId);
    const [threads, names, photos] = await Promise.all([
      this.db.chatThread.findMany({
        where: { companyId, talentId: { in: talentIds } },
        select: { talentId: true, listingId: true },
      }),
      this.talent.namesByIds(talentIds),
      this.talent.photosByIds(talentIds),
    ]);
    const open = new Set(threads.map((t) => `${t.talentId}:${t.listingId}`));
    return rows
      .filter((row) => !open.has(`${row.talentId}:${row.listingId}`))
      .slice(0, 50)
      .map((row) => ({
        applicationId: row.id,
        talentId: row.talentId,
        name: names.get(row.talentId) ?? "",
        photo: photos.get(row.talentId) ?? null,
        listing: { id: row.listingId, ...row.listing },
        cost: settings.unlockCost,
      }));
  }

  async thread(user: AuthUser, threadId: string) {
    return this.threadDto(user, await this.participantThread(user, threadId));
  }

  async messages(user: AuthUser, threadId: string, query: MessagesQuery) {
    await this.participantThread(user, threadId);
    const ascending = query.after !== undefined;
    const rows = await this.db.chatMessage.findMany({
      where: {
        threadId,
        ...(query.before !== undefined
          ? { id: { lt: BigInt(query.before) } }
          : {}),
        ...(query.after !== undefined
          ? { id: { gt: BigInt(query.after) } }
          : {}),
      },
      orderBy: { id: ascending ? "asc" : "desc" },
      take: query.limit,
    });
    const items = (ascending ? rows : rows.reverse()).map(messageDto);
    return { items, hasMore: rows.length === query.limit };
  }

  async markRead(user: AuthUser, threadId: string, lastReadMessageId: number) {
    const thread = await this.participantThread(user, threadId);
    const readId = BigInt(lastReadMessageId);
    // Read implies delivered (capped at the thread's latest message id).
    const deliveredId = BigInt(
      Math.max(
        0,
        Math.min(lastReadMessageId, Number(thread.lastMessageId ?? 0)),
      ),
    );
    // Single monotonic upsert + unread recount (atomic with concurrent sends via row lock on chat_read_state).
    const [state] = await this.db.$queryRaw<{ unread_count: number }[]>`
      INSERT INTO chat_read_state (
        thread_id,
        member_id,
        last_read_message_id,
        last_delivered_message_id,
        unread_count,
        updated_at
      )
      VALUES (
        ${threadId}::uuid,
        ${user.id}::uuid,
        ${readId},
        ${deliveredId},
        (
          SELECT count(*)::int FROM chat_messages m
           WHERE m.thread_id = ${threadId}::uuid
             AND m.id > ${readId}
             AND m.sender_member_id IS DISTINCT FROM ${user.id}::uuid
        ),
        now()
      )
      ON CONFLICT (thread_id, member_id) DO UPDATE
         SET last_read_message_id = GREATEST(
               chat_read_state.last_read_message_id,
               EXCLUDED.last_read_message_id
             ),
             last_delivered_message_id = GREATEST(
               chat_read_state.last_delivered_message_id,
               EXCLUDED.last_delivered_message_id
             ),
             unread_count = (
               SELECT count(*)::int FROM chat_messages m
                WHERE m.thread_id = chat_read_state.thread_id
                  AND m.id > GREATEST(
                    chat_read_state.last_read_message_id,
                    EXCLUDED.last_read_message_id
                  )
                  AND m.sender_member_id IS DISTINCT FROM chat_read_state.member_id
             ),
             updated_at = now()
      RETURNING unread_count`;
    const unread = state?.unread_count ?? 0;
    this.realtime.emitToMember(user.id, "unread.count", {
      threadId,
      chat: unread,
    });
    metrics.receipts.inc({ kind: "read" });
    await this.emitReceipt(user, thread);
    return { threadId, unread };
  }

  // ------------------------------------------------------------------ receipts

  /** Monotonic: a pointer never moves backwards. Returns true when it advanced. */
  private async advanceDelivered(
    memberId: string,
    threadId: string,
    messageId: number,
  ): Promise<boolean> {
    if (messageId <= 0) return false;
    const updated = await this.db.chatReadState.updateMany({
      where: {
        threadId,
        memberId,
        lastDeliveredMessageId: { lt: BigInt(messageId) },
      },
      data: { lastDeliveredMessageId: BigInt(messageId) },
    });
    return updated.count > 0;
  }

  /**
   * A device received messages up to `lastDeliveredMessageId` (socket
   * `delivered`). The pointer is capped at the thread's last message.
   */
  async markDelivered(
    user: AuthUser,
    threadId: string,
    lastDeliveredMessageId: number,
  ) {
    const thread = await this.participantThread(user, threadId);
    const capped = Math.min(
      lastDeliveredMessageId,
      Number(thread.lastMessageId ?? 0),
    );
    if (capped <= 0) return { threadId, advanced: false };
    await this.db.chatReadState.upsert({
      where: { threadId_memberId: { threadId, memberId: user.id } },
      create: { threadId, memberId: user.id },
      update: {},
    });
    const advanced = await this.advanceDelivered(user.id, threadId, capped);
    if (advanced) {
      metrics.receipts.inc({ kind: "delivered" });
      const message = await this.db.chatMessage.findUnique({
        where: { id: BigInt(capped) },
        select: { createdAt: true, senderMemberId: true },
      });
      if (message && message.senderMemberId !== user.id)
        metrics.messageDeliveryLatency.observe(
          Math.max(0, (Date.now() - message.createdAt.getTime()) / 1000),
        );
      await this.emitReceipt(user, thread);
    }
    return { threadId, advanced };
  }

  /** Read receipts and "online" are shared unless the member turned them off; minors default to off (Q-S2b). */
  async activityVisible(memberId: string): Promise<boolean> {
    const member = await this.db.member.findUnique({
      where: { id: memberId },
      select: {
        chatActivityVisible: true,
        talentProfile: { select: { isMinor: true } },
      },
    });
    return (
      member?.chatActivityVisible ?? !(member?.talentProfile?.isMinor ?? false)
    );
  }

  /**
   * Side-level pointers per thread for the side opposite `viewer`: the talent
   * sees "read by the company" when any teammate read (Q-S1b), so no
   * per-teammate state leaves the server. A talent who hides activity shares
   * delivered ticks only (Q-S1c).
   */
  private async sideReceipts(
    threads: ChatThread[],
    sideOf: (thread: ChatThread) => "COMPANY" | "TALENT",
  ) {
    const result = new Map<
      string,
      { lastDeliveredMessageId: string; lastReadMessageId: string | null }
    >();
    if (threads.length === 0 || !(await this.flags.isEnabled("chatReceipts")))
      return result;
    const rows = await this.db.chatReadState.findMany({
      where: { threadId: { in: threads.map((t) => t.id) } },
      select: {
        threadId: true,
        memberId: true,
        lastReadMessageId: true,
        lastDeliveredMessageId: true,
      },
    });
    const hidden = new Map<string, boolean>();
    for (const thread of threads)
      if (sideOf(thread) === "TALENT" && !hidden.has(thread.talentMemberId))
        hidden.set(
          thread.talentMemberId,
          !(await this.activityVisible(thread.talentMemberId)),
        );
    for (const thread of threads) {
      const talentSide = sideOf(thread) === "TALENT";
      const { read, delivered } = this.receiptPointers(
        rows,
        thread,
        talentSide,
      );
      const hideRead =
        talentSide && (hidden.get(thread.talentMemberId) ?? false);
      result.set(thread.id, {
        lastDeliveredMessageId: delivered.toString(),
        lastReadMessageId: hideRead ? null : read.toString(),
      });
    }
    return result;
  }

  private receiptPointers(
    rows: Pick<
      ChatReadState,
      "threadId" | "memberId" | "lastReadMessageId" | "lastDeliveredMessageId"
    >[],
    thread: ChatThread,
    talentSide: boolean,
  ) {
    let read = 0n;
    let delivered = 0n;
    for (const row of rows) {
      if (row.threadId !== thread.id) continue;
      if ((row.memberId === thread.talentMemberId) !== talentSide) continue;
      if (row.lastReadMessageId > read) read = row.lastReadMessageId;
      const reached =
        row.lastDeliveredMessageId > row.lastReadMessageId
          ? row.lastDeliveredMessageId
          : row.lastReadMessageId;
      if (reached > delivered) delivered = reached;
    }
    return { read, delivered };
  }

  /** The other side's pointers for thread DTOs. */
  private peerReceipts(
    user: Pick<AuthUser, "companyId">,
    threads: ChatThread[],
  ) {
    return this.sideReceipts(threads, (thread) =>
      thread.companyId === user.companyId ? "TALENT" : "COMPANY",
    );
  }

  /** Tells the thread room where the acting member's side now stands. */
  private async emitReceipt(
    user: Pick<AuthUser, "companyId">,
    thread: ChatThread,
  ): Promise<void> {
    const side = thread.companyId === user.companyId ? "COMPANY" : "TALENT";
    const pointers = (await this.sideReceipts([thread], () => side)).get(
      thread.id,
    );
    if (!pointers) return;
    this.realtime.emitToThread(thread.id, "receipt.updated", {
      threadId: thread.id,
      side,
      ...pointers,
    });
  }

  // ------------------------------------------------------------------ send

  /**
   * Shared by the socket `message.send` event and POST /chat/threads/:id/messages.
   * Idempotent per (sender, clientMsgId): a retry returns the stored message.
   */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: the send path is one transactional sequence shared by socket and REST
  async send(
    user: AuthUser,
    threadId: string,
    input: AnySendDto,
    socketDeviceId?: string,
  ) {
    if (user.status !== "ACTIVE" && user.status !== "PENDING_DELETION") {
      throw new DomainError(
        user.status === "SUSPENDED" ? "ACCOUNT_SUSPENDED" : "ACCOUNT_BLOCKED",
      );
    }
    const thread = await this.participantThread(user, threadId);
    const existing = await this.db.chatMessage.findUnique({
      where: {
        senderMemberId_clientMsgId: {
          senderMemberId: user.id,
          clientMsgId: input.clientMsgId,
        },
      },
    });
    if (existing) {
      if (existing.threadId !== threadId)
        throw new DomainError("IDEMPOTENCY_MISMATCH");
      return messageDto(existing);
    }
    const isCompany = thread.companyId === user.companyId;
    if (thread.status !== "OPEN") throw new DomainError("THREAD_CLOSED");
    if (!isCompany && !thread.firstCompanyMsgAt)
      throw new DomainError("CHAT_NOT_STARTED");
    if (
      (await this.blocks.blockedPeersOfCompany(thread.companyId)).includes(
        thread.talentMemberId,
      )
    ) {
      await this.db.chatThread.updateMany({
        where: { id: threadId, status: "OPEN" },
        data: { status: "BLOCKED" },
      });
      this.realtime.emitToThread(threadId, "thread.updated", {
        threadId,
        status: "BLOCKED",
      });
      this.realtime.clearRoom(threadRoom(threadId));
      throw new DomainError("MEMBER_BLOCKED");
    }
    const limit = await this.limiter.consume("chatSend", user.id);
    if (!limit.allowed)
      throw new DomainError("RATE_LIMITED", {
        retryAfterSeconds: Math.ceil(limit.retryAfterMs / 1000),
      });

    // Encrypted threads take only ciphertext (no masking: the server cannot read it, ADR 0008).
    const encrypted = "ciphertext" in input ? input : null;
    if (thread.encryption === "MLS" && !encrypted)
      throw new DomainError("E2EE_REQUIRED");
    if (thread.encryption !== "MLS" && encrypted)
      throw new DomainError("E2EE_NOT_ENABLED");
    const senderDeviceId = encrypted
      ? (socketDeviceId ??
        (await this.e2eeDeviceOf(user.id, encrypted.deviceId)))
      : null;
    if (encrypted && !senderDeviceId)
      throw new DomainError("E2EE_DEVICE_UNKNOWN");
    const text = encrypted ? "" : (input as SendDto).text;
    const revealed = thread.contactsRevealedAt !== null;
    const masked =
      revealed || encrypted
        ? { text, hits: 0, changed: false }
        : maskContacts(text);

    const encryption = encrypted
      ? {
          ciphertext: Buffer.from(encrypted.ciphertext, "base64"),
          epoch: BigInt(encrypted.epoch),
          senderDeviceId,
        }
      : {};

    try {
      const { message, recipients } = await runInTransaction(async (tx) => {
        if (encrypted)
          await this.assertCurrentEpoch(tx, threadId, encrypted.epoch);
        const recipients = isCompany
          ? [thread.talentMemberId]
          : await this.directory.activeMemberIds(thread.companyId, tx);
        const created = await tx.chatMessage.create({
          data: {
            threadId,
            senderMemberId: user.id,
            kind: "TEXT",
            bodyMasked: masked.text,
            bodyOriginalEnc: masked.changed ? encryptField(text) : null,
            maskHits: masked.hits,
            clientMsgId: input.clientMsgId,
            ...encryption,
          },
        });
        const now = created.createdAt;
        await tx.chatThread.update({
          where: { id: threadId },
          data: {
            lastMessageId: created.id,
            lastMessageAt: now,
            // Encrypted: clients compute previews from their decrypted copy.
            lastMessagePreview: masked.text.slice(0, 140),
            maskHitsTotal: { increment: masked.hits },
            ...(isCompany && !thread.firstCompanyMsgAt
              ? { firstCompanyMsgAt: now }
              : {}),
          },
        });
        for (const memberId of recipients)
          await tx.chatReadState.upsert({
            where: { threadId_memberId: { threadId, memberId } },
            create: { threadId, memberId, unreadCount: 1 },
            update: { unreadCount: { increment: 1 } },
          });
        if (!isCompany && !thread.firstTalentReplyAt)
          await this.recordFirstTalentReply(tx, threadId, now);
        await this.outbox.add(tx, {
          type: "chat.message_created",
          aggregateType: "thread",
          aggregateId: threadId,
          payload: {
            messageId: created.id.toString(),
            threadId,
            senderMemberId: user.id,
          },
        });
        return { message: created, recipients };
      });
      const dto = messageDto(message);
      this.realtime.emitToThread(threadId, "message.new", dto);
      for (const memberId of recipients)
        this.realtime.emitToMember(memberId, "thread.updated", {
          threadId,
          // Recipients' clients answer with a coalesced `delivered` receipt.
          lastMessageId: message.id.toString(),
          lastMessageAt: message.createdAt,
          preview: dto.text.slice(0, 140),
        });
      return dto;
    } catch (error) {
      // Concurrent retry with the same clientMsgId: return the winner.
      const winner = await this.db.chatMessage.findUnique({
        where: {
          senderMemberId_clientMsgId: {
            senderMemberId: user.id,
            clientMsgId: input.clientMsgId,
          },
        },
      });
      if (winner) return messageDto(winner);
      throw error;
    }
  }

  private async assertCurrentEpoch(tx: Tx, threadId: string, epoch: number) {
    // FOR SHARE serialises with commit acceptance (FOR UPDATE), so no message lands on a stale epoch.
    const [row] = await tx.$queryRaw<{ e2ee_epoch: bigint }[]>`
      SELECT e2ee_epoch FROM chat_threads WHERE id = ${threadId}::uuid FOR SHARE`;
    if (!row || row.e2ee_epoch !== BigInt(epoch))
      throw new DomainError("E2EE_EPOCH_CONFLICT", {
        epoch: row?.e2ee_epoch.toString() ?? null,
      });
  }

  private async recordFirstTalentReply(tx: Tx, threadId: string, now: Date) {
    // The talent's first reply cancels the pending no-reply refund.
    await tx.chatThread.updateMany({
      where: { id: threadId, firstTalentReplyAt: null },
      data: { firstTalentReplyAt: now },
    });
    // A refund already made stays made; only a pending one is cancelled.
    await tx.chatThread.updateMany({
      where: { id: threadId, refundStatus: "PENDING" },
      data: { refundStatus: "NOT_DUE" },
    });
  }

  private async systemMessage(
    tx: Tx,
    threadId: string,
    kind: "SYSTEM" | "AGREED_TERMS" | "POST_LINK",
    text: string,
    meta: Prisma.InputJsonValue,
    sender: string | null,
  ) {
    const message = await tx.chatMessage.create({
      data: {
        threadId,
        senderMemberId: sender,
        kind,
        bodyMasked: text.slice(0, 2000),
        meta,
      },
    });
    await tx.chatThread.update({
      where: { id: threadId },
      data: {
        lastMessageId: message.id,
        lastMessageAt: message.createdAt,
        lastMessagePreview: text.slice(0, 140),
      },
    });
    await tx.chatReadState.updateMany({
      where: { threadId, ...(sender ? { NOT: { memberId: sender } } : {}) },
      data: { unreadCount: { increment: 1 } },
    });
    return message;
  }

  // ------------------------------------------------------------------ agreed terms and post links

  async proposeTerms(user: AuthUser, threadId: string, input: AgreedTermsDto) {
    const thread = await this.participantThread(user, threadId);
    if (thread.companyId !== user.companyId) throw new DomainError("FORBIDDEN");
    if (thread.status !== "OPEN") throw new DomainError("THREAD_CLOSED");
    const listing = await this.listings.load(thread.listingId);
    const result = await runInTransaction(async (tx) => {
      const latest = await tx.agreedTerms.findFirst({
        where: { threadId },
        orderBy: { version: "desc" },
      });
      await tx.agreedTerms.updateMany({
        where: { threadId, status: { in: ["PROPOSED", "CONFIRMED"] } },
        data: { status: "SUPERSEDED" },
      });
      const terms = await tx.agreedTerms.create({
        data: {
          threadId,
          applicationId: thread.applicationId,
          amountPaise: BigInt(input.amountPaise),
          deliverables: maskContacts(input.deliverables).text,
          startDate: input.startDate ? new Date(input.startDate) : null,
          endDate: input.endDate ? new Date(input.endDate) : null,
          dueDates: input.dueDates ?? undefined,
          notes: input.notes ? maskContacts(input.notes).text : null,
          version: (latest?.version ?? 0) + 1,
          proposedBy: user.id,
        },
      });
      const message = await this.systemMessage(
        tx,
        threadId,
        "AGREED_TERMS",
        `Terms v${terms.version} proposed`,
        { agreedTermsId: terms.id, version: terms.version },
        user.id,
      );
      const companyName =
        (await this.company.byId(thread.companyId, tx))?.companyName ?? "";
      await this.outbox.add(tx, {
        type: "agreed_terms.proposed",
        aggregateType: "thread",
        aggregateId: threadId,
        notify: [
          notify(
            thread.talentMemberId,
            "agreed_terms.proposed",
            { companyName, listingTitle: listing.title },
            DEEP_LINKS.thread(threadId),
          ),
        ],
      });
      return { terms, message };
    });
    this.realtime.emitToThread(
      threadId,
      "message.new",
      messageDto(result.message),
    );
    return this.termsDto(result.terms);
  }

  async confirmTerms(user: AuthUser, termsId: string) {
    const terms = await this.db.agreedTerms.findUnique({
      where: { id: termsId },
    });
    if (!terms) throw new DomainError("AGREED_TERMS_NOT_FOUND");
    const thread = await this.participantThread(user, terms.threadId).catch(
      () => {
        throw new DomainError("AGREED_TERMS_NOT_FOUND");
      },
    );
    if (thread.talentMemberId !== user.id) throw new DomainError("FORBIDDEN");
    const listing = await this.listings.load(thread.listingId);
    const result = await runInTransaction(async (tx) => {
      const updated = await tx.agreedTerms.updateMany({
        where: { id: termsId, status: "PROPOSED" },
        data: {
          status: "CONFIRMED",
          confirmedBy: user.id,
          confirmedAt: new Date(),
        },
      });
      if (updated.count !== 1) throw new DomainError("INVALID_TRANSITION");
      const message = await this.systemMessage(
        tx,
        thread.id,
        "AGREED_TERMS",
        `Terms v${terms.version} confirmed`,
        { agreedTermsId: terms.id, version: terms.version, confirmed: true },
        user.id,
      );
      await this.outbox.add(tx, {
        type: "agreed_terms.confirmed",
        aggregateType: "thread",
        aggregateId: thread.id,
        notify: (
          await this.directory.activeMemberIds(thread.companyId, tx)
        ).map((memberId) =>
          notify(
            memberId,
            "agreed_terms.confirmed",
            { listingTitle: listing.title },
            DEEP_LINKS.thread(thread.id),
          ),
        ),
      });
      return message;
    });
    this.realtime.emitToThread(thread.id, "message.new", messageDto(result));
    return this.termsDto(
      await this.db.agreedTerms.findUniqueOrThrow({ where: { id: termsId } }),
    );
  }

  async terms(user: AuthUser, threadId: string) {
    await this.participantThread(user, threadId);
    const rows = await this.db.agreedTerms.findMany({
      where: { threadId },
      orderBy: { version: "desc" },
    });
    return rows.map((row) => this.termsDto(row));
  }

  private termsDto(terms: Prisma.AgreedTermsGetPayload<object>) {
    return {
      id: terms.id,
      threadId: terms.threadId,
      version: terms.version,
      status: terms.status,
      amountPaise: Number(terms.amountPaise),
      currency: "INR",
      deliverables: terms.deliverables,
      startDate: terms.startDate,
      endDate: terms.endDate,
      dueDates: terms.dueDates,
      notes: terms.notes,
      confirmedAt: terms.confirmedAt,
      createdAt: terms.createdAt,
    };
  }

  /** The selected talent shares the published post (host allow-list; never fetched). */
  async postLink(user: AuthUser, threadId: string, url: string) {
    const thread = await this.participantThread(user, threadId);
    if (thread.talentMemberId !== user.id) throw new DomainError("FORBIDDEN");
    if (thread.status !== "OPEN") throw new DomainError("THREAD_CLOSED");
    const application = await this.applications.findForPair(
      thread.listingId,
      thread.talentId,
    );
    if (application?.status !== "SELECTED")
      throw new DomainError("NOT_SELECTED");
    if (!isSocialPostUrl(url)) throw new DomainError("POST_LINK_NOT_ALLOWED");
    const parsed = new URL(url);
    const message = await runInTransaction((tx) =>
      this.systemMessage(
        tx,
        threadId,
        "POST_LINK",
        parsed.toString(),
        { url: parsed.toString() },
        user.id,
      ),
    );
    const dto = messageDto(message);
    this.realtime.emitToThread(threadId, "message.new", dto);
    return dto;
  }

  // ------------------------------------------------------------------ worker / cross-module hooks

  /** Contacts are revealed once the talent is SELECTED for the thread's listing. */
  async revealContacts(listingId: string, talentId: string): Promise<void> {
    const updated = await this.db.chatThread.updateMany({
      where: { listingId, talentId, contactsRevealedAt: null },
      data: { contactsRevealedAt: new Date() },
    });
    if (updated.count > 0) {
      const threads = await this.db.chatThread.findMany({
        where: { listingId, talentId },
        select: { id: true },
      });
      for (const thread of threads)
        this.realtime.emitToThread(thread.id, "thread.updated", {
          threadId: thread.id,
          contactsRevealed: true,
        });
    }
  }

  /** Blocking closes every open thread between the two members. */
  async closeThreadsBetween(a: string, b: string): Promise<void> {
    const memberships = await this.db.companyMember.findMany({
      where: { ...activeCompanyMembership, memberId: { in: [a, b] } },
      select: { memberId: true, companyId: true },
    });
    const threads = await this.db.chatThread.findMany({
      where: {
        status: "OPEN",
        OR: memberships.map(({ memberId, companyId }) => ({
          companyId,
          talentMemberId: memberId === a ? b : a,
        })),
      },
      select: { id: true },
    });
    if (threads.length === 0) return;
    await this.db.chatThread.updateMany({
      where: { id: { in: threads.map((t) => t.id) } },
      data: { status: "BLOCKED" },
    });
    for (const thread of threads) {
      this.realtime.emitToThread(thread.id, "thread.updated", {
        threadId: thread.id,
        status: "BLOCKED",
      });
      // Blocked members stop receiving typing, receipts and updates at once (D4).
      this.realtime.clearRoom(threadRoom(thread.id));
    }
  }

  /**
   * Idempotent 72-hour refund: only a PENDING thread without a talent reply
   * past its deadline is refunded, and the ledger's unique (reason, ref)
   * index makes a second credit impossible.
   */
  async refundIfDue(threadId: string): Promise<boolean> {
    const settings = await this.pricing.settings();
    const result = await runInTransaction(async (tx) => {
      const [thread] = await tx.$queryRaw<
        {
          company_id: string;
          company_member_id: string;
          unlock_ledger_id: bigint | null;
        }[]
      >`
        UPDATE chat_threads SET refund_status = 'REFUNDED', updated_at = now()
         WHERE id = ${threadId}::uuid AND refund_status = 'PENDING'
           AND first_talent_reply_at IS NULL AND refund_due_at <= now()
        RETURNING company_id, company_member_id, unlock_ledger_id`;
      if (!thread) return null;
      // Refund what was charged, not today's price.
      const debit = thread.unlock_ledger_id
        ? await tx.creditLedger.findUnique({
            where: { id: thread.unlock_ledger_id },
            select: { delta: true },
          })
        : null;
      const movement = await this.credits.move(tx, {
        companyId: thread.company_id,
        delta: debit ? -debit.delta : settings.unlockCost,
        reason: "NO_REPLY_REFUND",
        refType: "THREAD",
        refId: threadId,
        note: "Talent did not reply in time",
      });
      if (!movement.applied) return null;
      await this.outbox.add(tx, {
        type: "chat.refunded",
        aggregateType: "thread",
        aggregateId: threadId,
        notify: [
          notify(
            thread.company_member_id,
            "credits.refunded",
            { hours: settings.refundWindowHours },
            DEEP_LINKS.wallet(),
          ),
        ],
      });
      return thread.company_member_id;
    });
    if (!result) return false;
    metrics.creditRefunds.inc();
    this.realtime.emitToThread(threadId, "thread.updated", {
      threadId,
      refund: "REFUNDED",
    });
    return true;
  }

  // ------------------------------------------------------------------ moderation support

  /** Message (or thread) lookup for reports; the reporter must be a participant. */
  async reportTarget(
    reporter: AuthUser,
    type: "MESSAGE" | "THREAD",
    targetId: string,
  ) {
    if (type === "THREAD") {
      const thread = await this.participantThread(reporter, targetId);
      return {
        threadId: thread.id,
        memberId:
          thread.companyId === reporter.companyId
            ? thread.talentMemberId
            : await this.directory.ownerId(thread.companyId),
      };
    }
    if (!/^\d{1,19}$/.test(targetId)) throw new DomainError("NOT_FOUND");
    const message = await this.db.chatMessage.findUnique({
      where: { id: BigInt(targetId) },
    });
    if (!message) throw new DomainError("NOT_FOUND");
    await this.participantThread(reporter, message.threadId).catch(() => {
      throw new DomainError("NOT_FOUND");
    });
    return { threadId: message.threadId, memberId: message.senderMemberId };
  }

  /**
   * Encrypted thread reports: keeps only evidence for encrypted messages of
   * that thread (the reporter's own decryption; unverifiable without franking,
   * so staff see it labelled as reporter-supplied). Field-encrypted at rest.
   */
  async reportEvidence(
    threadId: string,
    evidence: { messageId: string; text: string }[] | undefined,
  ): Promise<string | null> {
    if (!evidence?.length) return null;
    const rows = await this.db.chatMessage.findMany({
      where: {
        threadId,
        id: { in: evidence.map((item) => BigInt(item.messageId)) },
        NOT: { ciphertext: null },
      },
      select: { id: true },
    });
    const allowed = new Set(rows.map((row) => row.id.toString()));
    const kept = evidence.filter((item) => allowed.has(item.messageId));
    return kept.length ? encryptField(JSON.stringify(kept)) : null;
  }

  /** Staff context for a report: Ã‚Â±10 messages, originals decrypted (caller audits access). */
  async moderationContext(
    type: "MESSAGE" | "THREAD",
    targetId: string,
    evidenceEnc?: string | null,
  ) {
    const evidence = new Map<string, string>(
      evidenceEnc
        ? (
            JSON.parse(decryptField(evidenceEnc)) as {
              messageId: string;
              text: string;
            }[]
          ).map((item) => [item.messageId, item.text])
        : [],
    );
    const anchor =
      type === "MESSAGE" && /^\d{1,19}$/.test(targetId)
        ? await this.db.chatMessage.findUnique({
            where: { id: BigInt(targetId) },
          })
        : null;
    const threadId = type === "THREAD" ? targetId : anchor?.threadId;
    if (!threadId) return null;
    const around = anchor?.id;
    const [before, after] = await Promise.all([
      this.db.chatMessage.findMany({
        where: { threadId, ...(around ? { id: { lte: around } } : {}) },
        orderBy: { id: "desc" },
        take: around ? 11 : 20,
      }),
      around
        ? this.db.chatMessage.findMany({
            where: { threadId, id: { gt: around } },
            orderBy: { id: "asc" },
            take: 10,
          })
        : [],
    ]);
    return {
      threadId,
      messages: [...before.reverse(), ...after].map((message) => ({
        ...messageDto(message),
        text: message.ciphertext
          ? (evidence.get(message.id.toString()) ?? "")
          : message.bodyMasked,
        original: message.bodyOriginalEnc
          ? decryptField(message.bodyOriginalEnc)
          : null,
        /** Encrypted message: text (if any) was submitted by the reporter. */
        reporterSupplied:
          message.ciphertext !== null && evidence.has(message.id.toString()),
        moderation: message.moderation,
        anchor: message.id === around,
      })),
    };
  }

  async removeMessage(tx: Tx, messageId: string): Promise<string | null> {
    if (!/^\d{1,19}$/.test(messageId)) throw new DomainError("NOT_FOUND");
    const message = await tx.chatMessage.findUnique({
      where: { id: BigInt(messageId) },
    });
    if (!message) throw new DomainError("NOT_FOUND");
    await tx.chatMessage.update({
      where: { id: message.id },
      data: { moderation: "REMOVED" },
    });
    this.realtime.emitToThread(message.threadId, "message.updated", {
      ...messageDto({ ...message, moderation: "REMOVED" }),
    });
    return message.senderMemberId;
  }

  /** Account deletion: encrypted originals are purged; masked text stays for the other party. */
  async purgeOriginals(tx: Tx, memberId: string): Promise<void> {
    await tx.chatMessage.updateMany({
      where: { senderMemberId: memberId, NOT: { bodyOriginalEnc: null } },
      data: { bodyOriginalEnc: null },
    });
    const owned = await tx.companyProfile.findUnique({
      where: { memberId },
      select: { id: true },
    });
    await tx.chatThread.updateMany({
      where: {
        status: "OPEN",
        OR: [
          { talentMemberId: memberId },
          ...(owned ? [{ companyId: owned.id }] : []),
        ],
      },
      data: { status: "CLOSED" },
    });
  }

  /** Messages a member sent (masked text) for their data export. */
  async exportMessages(memberId: string) {
    const rows = await this.db.chatMessage.findMany({
      where: { senderMemberId: memberId },
      orderBy: { id: "asc" },
      take: 10_000,
      select: {
        id: true,
        threadId: true,
        kind: true,
        bodyMasked: true,
        epoch: true,
        createdAt: true,
      },
    });
    // Encrypted messages export as metadata only; the full text is exported from the device (Q-X8).
    return rows.map((row) => ({
      id: row.id.toString(),
      threadId: row.threadId,
      kind: row.kind,
      text: row.epoch === null ? row.bodyMasked : null,
      endToEndEncrypted: row.epoch !== null,
      createdAt: row.createdAt,
    }));
  }

  async dueRefunds(limit = 500): Promise<string[]> {
    const rows = await this.db.chatThread.findMany({
      where: {
        refundStatus: "PENDING",
        firstTalentReplyAt: null,
        refundDueAt: { lte: new Date() },
      },
      select: { id: true },
      orderBy: { refundDueAt: "asc" },
      take: limit,
    });
    return rows.map((row) => row.id);
  }
}
